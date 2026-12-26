/** Admin console journey contract checks. No server required. */
import { readFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
let passed = 0;
let failed = 0;

function check(label, condition) {
  if (condition) {
    console.log(`  ok ${label}`);
    passed++;
  } else {
    console.error(`  FAIL ${label}`);
    failed++;
  }
}

console.log("\n=== Admin Console Flow ===\n");

const guard = read("src/components/admin/AdminRouteGuard.tsx");
check(
  "admin routes accept admin, super-admin, and sub-admin dashboard types",
  guard.includes('["admin", "super_admin", "sub_admin"]') &&
    guard.includes("ADMIN_DASHBOARD_TYPES.has(dashboard.dashboard_type)"),
);
check("portal users return to their own dashboard", guard.includes("getDashboardPath"));
check("unauthenticated admin routes use dedicated admin login", guard.includes('router.replace("/admin/login")'));
const adminIndex = read("src/app/admin/page.tsx");
check("admin root opens the dedicated admin login", adminIndex.includes('redirect("/admin/login")'));
const adminLogin = read("src/app/admin/login/page.tsx");
check("admin login accepts administration dashboard types only", adminLogin.includes("requiredDashboardTypes") && adminLogin.includes('"super_admin"') && adminLogin.includes('"sub_admin"'));

const auth = read("src/providers/AuthProvider.tsx");
check("global auth separates admin and portal login routes", auth.includes('pathname.startsWith("/admin") ? "/admin/login" : "/login"'));

const users = read("src/app/admin/users/page.tsx");
check("admin-created users retain normalized phone", users.includes("createUser({ ...form, phone })"));
check("admin user password validation matches backend strength", users.includes("(?=.*[^A-Za-z0-9])"));
check("admin users can filter Affiliate accounts", users.includes('["AFFILIATE", "Affiliates"]'));
const userDetail = read("src/app/admin/users/[id]/page.tsx");
check("admin user reactivation uses its dedicated endpoint", userDetail.includes("`/users/${id}/reactivate`"));
check("admin user activation errors remain visible", userDetail.includes("getApiErrorMessage(error)"));
check("reactivation control is not silently disabled by stale verification data", !userDetail.includes("disabled={saving || !user.password_created || !user.email_verified}"));

const documentService = read("src/lib/api/services/privateDocumentService.ts");
check("private documents are fetched with authenticated API client", documentService.includes("/private-documents/${ownerType}/${documentId}"));
check("private documents are opened from authenticated blobs", documentService.includes('responseType: "blob"') && documentService.includes("createObjectURL"));

const suppliers = read("src/app/admin/suppliers/[id]/page.tsx");
const agents = read("src/app/admin/agents/[id]/page.tsx");
const operationsService = read("src/lib/api/services/operationsService.ts");
const nextConfig = read("next.config.ts");
const countrySettings = read("src/app/admin/settings/countries/page.tsx");
const geoHooks = read("src/hooks/useGeo.ts");
const reviewList = read("src/components/operations/ReviewListPage.tsx");
const adminDashboard = read("src/app/admin/dashboard/page.tsx");
const adminReports = read("src/app/admin/reports/page.tsx");
const supplierDashboard = read("src/app/supplier/dashboard/page.tsx");
const supplierReports = read("src/app/supplier/reports/page.tsx");
const actionModal = read("src/components/operations/ActionModal.tsx");
const dataTable = read("src/components/ui/DataTable.tsx");
const dateRangePicker = read("src/components/ui/DateRangePicker.tsx");
check(
  "admin review filters use one clearable start-to-end calendar",
  dateRangePicker.includes("function selectDate(date: Date)") &&
    dateRangePicker.includes("Now select an end date") &&
    dateRangePicker.includes("Clear range") &&
    dateRangePicker.includes("Select date range") &&
    !dateRangePicker.includes("startButtonRef") &&
    !dateRangePicker.includes("endButtonRef") &&
    reviewList.includes("<DateRangePicker") &&
    reviewList.includes("setStartDate(nextStartDate)") &&
    reviewList.includes("setEndDate(nextEndDate)"),
);
check(
  "portal country forms load the complete catalogue while the header keeps its public active-country source",
  geoHooks.includes('api.get("/settings/countries"') &&
    geoHooks.includes("limit: 1000") &&
    !geoHooks.includes('api.get("/geo/countries")'),
);
check(
  "all dashboard and report date filters use the shared range calendar",
  [adminDashboard, adminReports, supplierDashboard, supplierReports].every((source) => source.includes("<DateRangePicker")) &&
    [adminDashboard, adminReports, supplierDashboard, supplierReports].every((source) => !source.includes("<DatePicker")),
);
check(
  "affiliate directory includes the shared country and date-range filters",
  reviewList.includes('module === "affiliates"') &&
    reviewList.includes("supportsDirectoryFilters") &&
    reviewList.includes("statusFilters.start_date") &&
    reviewList.includes("statusFilters.end_date"),
);
check(
  "wide admin tables expose dynamic horizontal navigation controls before the table footer",
  dataTable.includes("horizontalOverflow") &&
    dataTable.includes("updateHorizontalScrollState") &&
    dataTable.includes('aria-label="Show previous table columns"') &&
    dataTable.includes('aria-label="Show more table columns"') &&
    dataTable.includes("More columns available"),
);
check(
  "admin can create suppliers, agents, and affiliates through slash-safe proxy routes",
  operationsService.includes('api.post<{ data: ReviewRecord }>(`/${module}/`, payload)') &&
    nextConfig.includes('["suppliers", "agents", "affiliates"]') &&
    nextConfig.includes('destination: `${apiProxyTarget}/api/${module}/`'),
);
check(
  "add-city loads states from the modal country and normalizes an optional state",
  countrySettings.includes("states: formStates") &&
    countrySettings.includes("setFormCountryId(Number(nextForm.country_id) || null)") &&
    countrySettings.includes("state_id: nextForm.state_id ? Number(nextForm.state_id) : null"),
);
check(
  "city controls use city permissions and newly added states invalidate geo cache",
  countrySettings.includes('hasPermission("cities.create")') &&
    countrySettings.includes('hasPermission("cities.edit")') &&
    countrySettings.includes("invalidateGeoStates(Number(form.country_id) || undefined)") &&
    geoHooks.includes("export function invalidateGeoStates"),
);
check(
  "admin supplier creation collects login details, country, and operating currency",
  reviewList.includes('{ name: "supplier_name", label: "Supplier Name", required: true }') &&
    reviewList.includes('{ name: "email", label: "Email", type: "email", required: true }') &&
    reviewList.includes('{ name: "password", label: "Password", type: "password", required: true }') &&
    reviewList.includes('name: "country_id"') &&
    reviewList.includes('name: "currency"') &&
    reviewList.includes('label: "Operating Currency"') &&
    reviewList.includes("loadCurrencyList()") &&
    reviewList.includes('render: (row) => row.id'),
);
check(
  "admin agent and affiliate creation collect login details and display numeric ids",
  reviewList.includes('{ name: "agent_name", label: "Agent Name", required: true }') &&
    reviewList.includes('{ name: "name", label: "Affiliate Name", required: true }') &&
    (reviewList.match(/\{ name: "email", label: "Email", type: "email", required: true \}/g) || []).length >= 3 &&
    (reviewList.match(/\{ name: "password", label: "Password", type: "password", required: true \}/g) || []).length >= 3 &&
    reviewList.includes('render: (row) => row.id'),
);
check(
  "admin registration passwords can be shown and hidden",
  actionModal.includes('field.type === "password"') &&
    actionModal.includes('`Show ${field.label}`') &&
    actionModal.includes('`Hide ${field.label}`') &&
    actionModal.includes("visiblePasswords"),
);
const cmsShared = read("src/app/admin/cms/cmsShared.tsx");
check(
  "Country Pages restrict persisted field lengths and let editors clear optional content",
  cmsShared.includes('maxLength: 400') &&
    cmsShared.includes('body[f.key] = null') &&
    cmsShared.includes('maxLength={f.maxLength}'),
);
check(
  "Country Pages do not offer a country that already has a page",
  cmsShared.includes('!items.some((item) => Number(item.country_id) === country.id)'),
);
check(
  "shared action modals close with Escape or a backdrop click when not saving",
  actionModal.includes('event.key === "Escape"') &&
    actionModal.includes('event.target === event.currentTarget') &&
    actionModal.includes('aria-modal="true"'),
);
check("supplier commission banner omits the misleading approve request action", !suppliers.includes("Approve request"));
check(
  "supplier vehicle cards exclude the admin-only inspection date",
  !suppliers.includes("Inspection Date") && !suppliers.includes("vehicle.reviewed_at"),
);
check(
  "supplier detail only shows operational data suppliers can provide",
  suppliers.includes("Target Market") &&
    suppliers.includes("Destinations Served") &&
    !suppliers.includes("Monthly Volume Capacity") &&
    !suppliers.includes("monthly_customers_count"),
);
check("supplier document review uses private document service", suppliers.includes('openPrivateDocument("supplier"'));
const suppliersCompact = suppliers.replace(/\s+/g, " "); // tolerate formatter line-wrapping
check(
  "supplier document and vehicle filenames stay within their cards",
  suppliersCompact.includes('className="mt-0.5 truncate text-xs font-medium text-dash-muted" title={fileName}') &&
    suppliersCompact.includes('className="min-w-0 flex-1"') &&
    suppliersCompact.includes('className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs'),
);
check("agent document review uses private document service", agents.includes('openPrivateDocument("agent"'));
check("admin can approve and reject individual agent documents", agents.includes("reviewAgentDocument") && agents.includes("Reject agent document"));

const bookingService = read("src/lib/api/services/bookingService.ts");
check("admin booking create contract uses backend traveller counts", bookingService.includes("no_of_adults: number") && bookingService.includes("no_of_children?: number"));
check("booking filters use backend booking_status", bookingService.includes("booking_status?: string"));
const bookingActions = read("src/components/bookings/BookingActionMenu.tsx");
const bookingList = read("src/app/admin/bookings/page.tsx");
check(
  "admin confirms cancellation requests through the cancellation workflow",
  bookingActions.includes('normalizedStatus === "cancellation_requested"') &&
    bookingActions.includes("isCancellationRequested && onApproveCancellation") &&
    bookingActions.includes("onApproveCancellation") &&
    bookingList.includes("approveBookingCancellation") &&
    bookingService.includes("/cancellation-request/approve"),
);
const bookingDetail = read("src/app/admin/bookings/[id]/page.tsx");
check(
  "booking detail can confirm or decline a customer cancellation request",
  bookingDetail.includes("Confirm Cancellation") &&
    bookingDetail.includes("Decline Request") &&
    bookingDetail.includes("/cancellation-request/reject") &&
    bookingDetail.includes('booking.booking_status === "cancellation_requested"'),
);
check("admin booking detail renders serialized add-on snapshots", bookingDetail.includes("activity_name_snapshot") && bookingDetail.includes("accommodation_name_snapshot") && bookingDetail.includes("extension_name_snapshot"));
check("admin booking detail exposes all note channels", bookingDetail.includes("booking.customer_notes") && bookingDetail.includes("booking.admin_notes"));
check("admin booking detail removes the legacy communications log in favour of portal messages", bookingDetail.includes('title="Portal Messages"') && !bookingDetail.includes('title="Communications"'));
const adminBookingMessages = read("src/components/messaging/AdminBookingConversationHistory.tsx");
const messagingService = read("src/lib/api/services/messagingService.ts");
check("admin booking detail shows customer and agent portal messages for the same booking", bookingDetail.includes("AdminBookingConversationHistory") && adminBookingMessages.includes("getAdminBookingConversations") && messagingService.includes("/admin/messages/booking-conversations/"));
check("admin can reply separately to supplier and agent or customer booking messages", adminBookingMessages.includes("recipientRole") && adminBookingMessages.includes("replyToAdminBookingConversation") && messagingService.includes("/admin/messages/booking-conversations/${conversationId}/messages"));
check("admin booking detail mirrors supplier and agent settlement fields", ["Booking Payment Status", "Supplier Payments", "Supplier Net Payable", "Supplier Payment Status", "Supplier Payment Date", "Cancellation Reason", "Agent Payments", "Agent Price After Commission"].every((label) => bookingDetail.includes(label)));
check(
  "admin financial breakdown excludes markup and deducts partner commission from Tourvaa revenue",
  !bookingDetail.includes('label="Tourvaa Markup"') &&
    bookingDetail.includes('label="Tourvaa Gross Revenue"') &&
    bookingDetail.includes("formatDisplayCurrency(booking.tourvaa_net_revenue, financialCurrency)"),
);
check(
  "admin can make a customer-requested travel date change with calendar validation",
  bookingDetail.includes("Change Travel Date") &&
    bookingDetail.includes("/travel-date") &&
    bookingDetail.includes("getCalendar(booking.tour_id)") &&
    bookingDetail.includes("Only active tour departures with enough seats") &&
    bookingDetail.includes("remainingSeats >= requiredSeats"),
);

const payments = read("src/lib/api/services/paymentService.ts");
check("payment operations use capture, void, refund, and status contracts", ["/capture", "/void", "/refund", "/status"].every((path) => payments.includes(path)));
const paymentPage = read("src/app/admin/payments/page.tsx");
check("admin payment list keeps long gateway references and customer details within their columns", paymentPage.includes('className="block max-w-48 truncate"') && paymentPage.includes('className="max-w-52"') && paymentPage.includes('minWidthClass="min-w-[1680px]"'));

const invoices = read("src/lib/api/services/invoiceService.ts");
check("invoice downloads carry authorization through blob requests", invoices.includes('responseType: "blob"'));
check("invoice downloads validate real PDFs and delay URL cleanup", invoices.includes('signature !== "%PDF-"') && invoices.includes("window.setTimeout") && invoices.includes("link.remove()"));
check(
  "invoice downloads use an authenticated portal-scoped helper",
  ["src/app/admin/invoices/page.tsx", "src/app/customer/invoices/page.tsx", "src/app/agent/invoices/page.tsx", "src/app/agent/bookings/[id]/page.tsx"].every((path) => read(path).includes("downloadInvoicePdf")) &&
    read("src/app/supplier/invoices/page.tsx").includes("downloadSupplierInvoicePdf"),
);

const dashboard = read("src/app/admin/dashboard/page.tsx");
// The dashboard keeps an inline approve/reject action for suppliers, but
// agent approvals are reviewed on the agent detail page instead (see
// app/admin/agents/[id]/page.tsx, which calls approveReviewRecord("agents", id)).
check("dashboard approval actions call the supplier approve endpoint", dashboard.includes("/suppliers/${id}/approve"));
check("dashboard links pending agents to their review page instead of approving inline", dashboard.includes("/admin/agents/${a.id}") && !dashboard.includes("/agents/${id}/approve") && !dashboard.includes("/agents/${a.id}/approve"));

const tourApproval = read("src/app/admin/tour-approval/page.tsx");
check("tour review uses version approval endpoints", tourApproval.includes("/tours/pending-approval") && tourApproval.includes("/versions/${v.id}/approve"));
check("tour review guard matches backend publish permission", tourApproval.includes('requiredPermission="tours.publish"'));
check("tour approval titles link to the admin tour editor", tourApproval.includes('href={`/admin/tours/${v.tour_id}/edit`}'));
check("tour approval compares pending submissions with the last approved baseline", tourApproval.includes("function approvedBaseline") && tourApproval.includes('candidate.status === "approved"'));

const adminTours = read("src/app/admin/tours/page.tsx");
check(
  "admin tours only offer Publish when the backend marks a tour review-ready",
  adminTours.includes('row.publish_ready === true && canPublish') &&
    adminTours.includes('row.status === "pending_approval"') &&
    adminTours.includes('href="/admin/tour-approval"'),
);
check(
  "tour status failures show the backend workflow message",
  adminTours.includes("payload?.message || payload?.detail"),
);
check(
  "admin tour View Live uses the canonical country and tour slug URL",
  adminTours.includes('import { publicTourUrl } from "@/lib/utils/tourUrl"') &&
    adminTours.includes("const liveUrl = publicTourUrl({") &&
    adminTours.includes("href={liveUrl}") &&
    !adminTours.includes('href={`/tours/${row.id}/${row.slug}`}'),
);

const refunds = read("src/app/admin/refunds/page.tsx");
check("refund screen uses a permission accepted by cancellation APIs", refunds.includes('requiredPermission="bookings.view"'));

const globalStyles = read("src/app/globals.css");
check(
  "admin reports print every result row in a dedicated A4 report view",
  adminReports.includes("admin-report-print-table") &&
    adminReports.includes('rows={rows.map((row, index) => ({ ...row, id: index }))}') &&
    globalStyles.includes("@page admin-report") &&
    globalStyles.includes("size: A4 landscape"),
);
check(
  "admin report print hides portal chrome",
  globalStyles.includes("body:has(.admin-report-print-root) aside") &&
    globalStyles.includes("body:has(.admin-report-print-root) main > header"),
);

const navigation = read("src/lib/constants/navigation.ts");
check("admin navigation exposes tour approvals", navigation.includes('href: "/admin/tour-approval"'));
check("admin navigation exposes cancellations and refunds", navigation.includes('href: "/admin/refunds"'));

const tourWorkspace = read("src/components/tours/TourWorkspace.tsx");
const tourCreateForm = read("src/components/cms/TourFormPage.tsx");
// Admin tour create/edit are thin wrappers (create/page.tsx, TourEditPage.tsx)
// around the shared TourWizard component, which owns the workspace header,
// tabs, content, and stepper - assertions below target TourWizard.tsx.
const tourWizard = read("src/components/tours/TourWizard.tsx");
check(
  "admin tour create and edit share the upgraded workspace header",
  tourCreateForm.includes("TourWorkspaceHeader") &&
    tourWizard.includes("TourWorkspaceHeader") &&
    tourWorkspace.includes("Admin Tour Workspace"),
);
const wizardSteps = read("src/components/tours/wizard/steps.ts");
check(
  "admin tour creation shows guided completion stages",
  wizardSteps.includes('label: "Basic Information"') &&
    wizardSteps.includes('label: "Overview, Location & Category"') &&
    wizardSteps.includes('label: "Review & Submit"'),
);
check(
  "admin tour editor uses the common tab and content-card workflow",
  tourWizard.includes("TourWorkspaceContent") &&
    tourWizard.includes("WizardSideStepper") &&
    tourWizard.includes("STEP_FORM_IDS") &&
    ["Itinerary", "Pricing & Discounts", "Calendar & Availability"].every((label) =>
      wizardSteps.includes(`label: "${label}"`)
    ),
);
check(
  "admin tour sections support explicit step completion",
  tourWizard.includes("visitedSteps") &&
    tourWizard.includes("selectStep") &&
    tourWizard.includes("useStepCompletion") &&
    tourWizard.includes('basePath = isSupplier ? "/supplier/tours" : "/admin/tours"'),
);
check("embedded edit form avoids a duplicate workspace header", tourWizard.includes("tourId={tourId} embedded"));

console.log(`\nAdmin flow: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
