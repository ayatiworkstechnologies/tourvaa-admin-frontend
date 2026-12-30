/** Runs backend source and OpenAPI checks against a sibling checkout.
 * Single-repository CI can omit the checkout when no read token is available. */
import { existsSync, readFileSync, readdirSync } from "fs";
import { dirname, extname, join, relative, resolve } from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backendCandidates = process.env.TOURVAA_BACKEND_ROOT
  ? [resolve(process.env.TOURVAA_BACKEND_ROOT)]
  : [resolve(root, "../tourvaa-admin-backend"), resolve(root, "../backend")];
const backendRoot = backendCandidates.find((candidate) => existsSync(candidate));

if (!backendRoot) {
  console.log("\n=== Frontend / Backend API Contract ===\n");
  if (process.env.CI && process.env.TOURVAA_REQUIRE_BACKEND !== "true" && !process.env.TOURVAA_BACKEND_ROOT) {
    console.log("  skipped: backend route and portal source checks require BACKEND_CHECKOUT_TOKEN in single-repo CI");
    process.exit(0);
  }
  console.error("  failed: backend checkout not found; set TOURVAA_BACKEND_ROOT when it is not a sibling directory");
  process.exit(1);
}

// Keep the seven backend source assertions alongside the OpenAPI checks.
// The Agent and Supplier UI suites always run, including on fork PRs.
const readBackend = (path) => readFileSync(resolve(backendRoot, path), "utf8");
function check(label, condition) {
  if (!condition) {
    console.error(`  FAIL ${label}`);
    process.exitCode = 1;
  } else {
    console.log(`  ok ${label}`);
  }
}
const bookingService = readBackend("app/services/bookings.py");
check(
  "provisional unpaid bookings stay agent-visible but remain hidden from operational portals",
  bookingService.includes('if role != "agent":') &&
    bookingService.includes('Booking.payment_status.notin_(("unpaid", "pending", "failed"))') &&
    bookingService.includes("Booking.agent_hidden_at.is_(None)"),
);
check(
  "remove-from-bookings eligibility requires an abandoned agent gateway checkout",
  bookingService.includes('data["has_abandoned_gateway_payment"]') &&
    bookingService.includes('Payment.payment_status == "abandoned"') &&
    bookingService.includes('Payment.gateway.in_(("stripe", "paypal"))'),
);
const agentService = readBackend("app/services/agents.py");
const notificationTriggers = readBackend("app/utils/notification_triggers.py");
check("commission requests notify admins in-app and by email", agentService.includes("notify_agent_commission_requested") && notificationTriggers.includes('notification_type="agent_commission_requested"') && notificationTriggers.includes('key="agent_commission_requested"'));
check("commission decisions notify the agent in-app and by email", agentService.includes("notify_agent_commission_decision") && notificationTriggers.includes('notification_type=f"agent_commission_{decision}"') && notificationTriggers.includes('f"agent_commission_{decision}"'));
check("supplier assignment creates both an in-app notification and durable email delivery", bookingService.includes("def _notify_supplier_booking_assigned") && bookingService.includes('notification_type="supplier_booking_assigned"') && bookingService.includes('_notify_supplier_booking_assigned(db, booking, event="booking_created")') && bookingService.includes('_notify_supplier_booking_assigned(db, booking, event="supplier_assigned")'));
check(
  "supplier booking detail masks agent reservation payment state before rendering actions",
  bookingService.includes('data = _hide_agent_reservation_payment_from_supplier(_supplier_safe(data, booking), booking)') &&
    bookingService.includes('data["booking_status"] = (') &&
    bookingService.includes('"pending_supplier_acceptance"'),
);
const tourService = readBackend("app/services/tours.py");
const cmsService = readBackend("app/services/cms.py");
check(
  "supplier operating currency is authoritative for tours and pricing slabs",
  cmsService.includes('payload["currency"] = supplier.currency.strip().upper()') &&
    tourService.includes("_apply_tour_currency") &&
    !tourService.includes("_normalize_pricing_to_usd"),
);

const registryScript = [
  "import json",
  "from app.main import app",
  "schema = app.openapi()",
  "print(json.dumps([{'path': path, 'methods': [method.upper() for method in operations.keys()]} for path, operations in schema['paths'].items()]))",
].join("; ");
const python = process.env.TOURVAA_TEST_PYTHON || [
  "venv/Scripts/python.exe", ".venv/Scripts/python.exe", "venv/bin/python", ".venv/bin/python",
].map((path) => resolve(backendRoot, path)).find(existsSync) || "python";
const registryResult = spawnSync(python, ["-c", registryScript], { cwd: backendRoot, encoding: "utf8" });
if (registryResult.status !== 0) {
  console.error(registryResult.stderr || registryResult.error?.message || "Could not load the FastAPI route registry");
  process.exit(1);
}
const registry = JSON.parse(registryResult.stdout.trim().split(/\r?\n/).at(-1));

function filesIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return filesIn(path);
    return [".ts", ".tsx"].includes(extname(entry.name)) ? [path] : [];
  });
}

function normalizeFrontendPath(client, value) {
  if (/^https?:\/\//.test(value) || !value.startsWith("/")) return null;
  const prefix = client === "publicApi" ? "/api/public" : client === "cmsApi" ? "/api/cms" : "/api";
  let clean = value.replace(/\$\{buildQuery\([^}]+\)\}/g, "").split("?")[0].replace(/\$\{[^}]+\}/g, "{value}");
  if (value.includes("?") && clean.endsWith("{value}")) clean = clean.slice(0, -7);
  return `${prefix}${clean}`.replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
}

function routeMatches(frontendPath, backendPath) {
  const frontendParts = frontendPath.split("/").filter(Boolean);
  const backendParts = backendPath.replace(/\/$/, "").split("/").filter(Boolean);
  return frontendParts.length === backendParts.length && backendParts.every((part, index) => part.startsWith("{") || frontendParts[index].startsWith("{") || part === frontendParts[index]);
}

const calls = [];
for (const file of filesIn(resolve(root, "src"))) {
  const source = readFileSync(file, "utf8");
  const pattern = /\b(api|publicApi|cmsApi|authAxios)\.(get|post|put|patch|delete)\s*\(\s*(["'`])([^"'`]+)\3/g;
  for (const match of source.matchAll(pattern)) {
    const path = normalizeFrontendPath(match[1], match[4]);
    if (path) calls.push({ method: match[2].toUpperCase(), path, file: relative(root, file) });
  }
}

const ignored = new Set([
  // Next.js same-origin endpoints, not FastAPI routes.
  "GET /api/settings/public",
]);
const missing = calls.filter((call) => !ignored.has(`${call.method} ${call.path}`) && !registry.some((route) => route.methods.includes(call.method) && routeMatches(call.path, route.path)));
const uniqueMissing = [...new Map(missing.map((item) => [`${item.method} ${item.path} ${item.file}`, item])).values()];

console.log("\n=== Frontend / Backend API Contract ===\n");
if (uniqueMissing.length) {
  uniqueMissing.forEach((item) => console.error(`  FAIL ${item.method} ${item.path} (${item.file})`));
  console.error(`\nContract: ${calls.length - uniqueMissing.length} matched, ${uniqueMissing.length} missing`);
  process.exit(1);
}
console.log(`  ok all ${calls.length} statically declared frontend API calls match FastAPI routes`);
console.log(process.exitCode ? "\nContract: failed" : "\nContract: passed");
