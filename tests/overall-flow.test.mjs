/** Cross-portal and affiliate journey contract checks. No server required. */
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

console.log("\n=== Overall Frontend Flow ===\n");

const validators = read("src/lib/utils/validators.ts");
check("shared password validator matches backend special-character rule", validators.includes("/[^A-Za-z0-9]/.test(value)"));
check("shared password guidance describes the full backend rule", validators.includes("a special character"));

const login = read("src/app/(public)/login/page.tsx");
check("login preserves customer portal redirects", login.includes('customer: "/customer/"'));
check("login preserves supplier portal redirects", login.includes('supplier: "/supplier/"'));
check("login preserves agent portal redirects", login.includes('"agent-reseller": "/agent/"'));
check("login preserves affiliate portal redirects", login.includes('affiliate: "/affiliate/"'));
check("login rejects redirects outside the authenticated role portal", login.includes("requested.startsWith(prefix)"));

const chat = read("src/components/public/ChatWidget.tsx");
check("chat booking uses the customer portal endpoint", chat.includes('api.post("/customer/bookings"'));
check("chat no longer calls the nonexistent customers-me booking route", !chat.includes("/customers/me/bookings"));
check("chat login guidance points to the frontend login page", chat.includes("Open /login"));
check(
  "Scout launcher reveals its label only on hover or keyboard focus",
  chat.includes('role="tooltip"') &&
    chat.includes("group-hover:opacity-100") &&
    chat.includes("group-focus-visible:opacity-100") &&
    chat.includes("Chat with Scout AI"),
);
check("Scout launcher stays out of the way while visitors scroll down catalogue cards", chat.includes("if (goingDown) setLauncherVisible(false)") && !chat.includes("hideTimer"));

const publicHomepage = read("src/app/(public)/page.tsx");
const homepageSections = [
  "src/components/public/home/HeroSection.tsx",
  "src/components/public/home/TrendingToursSection.tsx",
  "src/components/public/home/HandpickedToursSection.tsx",
  "src/components/public/home/CountriesWorthExploringSection.tsx",
].map(read).join("\n");
check("homepage does not ship fictional tour or destination fallbacks", !publicHomepage.includes("DEMO_TRENDING_TOURS") && !publicHomepage.includes("DEMO_HANDPICKED_TOURS") && !publicHomepage.includes("DEMO_PLACES"));
check("homepage tour cards do not invent ratings or discounts", !publicHomepage.includes('"2,050 reviews"') && !publicHomepage.includes('"Save 25%"') && !publicHomepage.includes('?? 4.8'));
check("homepage has truthful empty collection states", homepageSections.includes("No featured tours are available yet.") && homepageSections.includes("No destinations are available yet."));
check("homepage fallbacks use bundled images", homepageSections.includes('"/images/hero-1.jpg"') && !homepageSections.includes("images.unsplash.com"));
const homeHelpers = read("src/components/public/home/HomeHelpers.tsx");
const dealsPage = read("src/app/(public)/deals/page.tsx");
const comparePage = read("src/app/(public)/compare/page.tsx");
const newsletter = read("src/components/public/home/HomeNewsletterBanner.tsx");
check("homepage reveal blocks have a visible fallback when observer delivery is delayed", homeHelpers.includes("fallbackTimer") && homeHelpers.includes('node.classList.add("is-visible")'));
check("compare only marks accommodation included with explicit matching data", comparePage.includes("accommodationExplicitlyExcluded") && comparePage.includes("accommodationIncluded") && !comparePage.includes('"3-4 Star Hostels & Hotels"'));
check("deals page does not repeat the same catalogue in country and category rails", !dealsPage.includes("byCountry") && !dealsPage.includes("byCategory"));
check("newsletter calls its email action Subscribe", newsletter.includes('"Subscribe"') && !newsletter.includes('"Register"'));

const publicLayout = read("src/components/public/PublicLayout.tsx");
const publicSettings = read("src/providers/PublicSettingsProvider.tsx");
const publicFooter = read("src/components/public/PublicFooter.tsx");
const agentPortalLayout = read("src/app/agent-portal/layout.tsx");
const supplierPortalLayout = read("src/app/supplier-portal/layout.tsx");
const affiliatePortalLayout = read("src/app/affiliate-portal/layout.tsx");
const affiliatePortalLanding = read("src/app/affiliate-portal/AffiliatePortalContent.tsx");
const partnerPortalFooter = read("src/components/public/portal/PartnerPortalFooter.tsx");
const partnerPortalHeader = read("src/components/public/portal/PortalPublicHeader.tsx");
const agentPortalLanding = read("src/app/agent-portal/page.tsx");
const publicContactSources = [
  "src/app/(public)/contact/page.tsx",
  "src/app/(public)/account-status/page.tsx",
  "src/app/(public)/cancellation-policy/page.tsx",
  "src/app/(public)/privacy-policy/page.tsx",
  "src/app/(public)/terms/page.tsx",
  // Replaces the removed /join/affiliate landing page (project status T19):
  // the affiliate portal's public auth page is now that entry point.
  "src/app/affiliate-portal/login/page.tsx",
].map(read).join("\n");
check("public layout loads settings once for all public contact surfaces", publicLayout.includes("<PublicSettingsProvider>") && publicSettings.includes("fetchPublicSettings()"));
check("public contact surfaces use configured support details", publicContactSources.includes("usePublicSettings") || publicContactSources.includes("ConfiguredSupportEmail"));
check("public contact surfaces contain no hardcoded Tourvaa contact links", !publicContactSources.includes("mailto:hello@tourvaa.com") && !publicContactSources.includes("mailto:support@tourvaa.com") && !publicContactSources.includes("tel:+919876543210"));
const contactPage = read("src/app/(public)/contact/page.tsx") + read("src/lib/cms/contact.ts");
const legalPageLayout = read("src/components/public/LegalPageLayout.tsx");
check(
  "legal pages return authenticated users to their role dashboard",
  legalPageLayout.includes("getDashboardPath(user.role?.slug") &&
    legalPageLayout.includes("user.dashboard_route ||") &&
    legalPageLayout.includes("Back to Dashboard") &&
    legalPageLayout.includes("href={dashboardHref}"),
);
check(
  "public contact combines a selected country code with a country-validated local mobile number",
  contactPage.includes("<CountryPhoneInput") &&
    contactPage.includes("phoneValidationError(phoneCountryIso, formValues.phone)") &&
    contactPage.includes("combinePhone(dialCodeForIso(phoneCountryIso), formValues.phone)"),
);
check(
  "CMS partner cards retain live supplier, agent, and contact destination fallbacks",
  contactPage.includes("DEFAULT_PARTNERS") &&
    contactPage.includes('button_url: "/supplier-portal/login?tab=register"') &&
    contactPage.includes('button_url: "/agent-portal/login?tab=register"') &&
    contactPage.includes('button_url: "/contact#contact-form-section"') &&
    contactPage.includes("partners[0].button_url || DEFAULT_PARTNERS[0].button_url") &&
    contactPage.includes("partners[1].button_url || DEFAULT_PARTNERS[1].button_url") &&
    contactPage.includes("partners[2].button_url || DEFAULT_PARTNERS[2].button_url") &&
    !contactPage.includes('href="/portal/supplier/login"') &&
    !contactPage.includes('href="/portal/agent/login"') &&
    !contactPage.includes('href="/portal"'),
);
check("legacy seeded contact placeholders are suppressed", publicSettings.includes("PLACEHOLDER_EMAILS") && publicSettings.includes("PLACEHOLDER_PHONES") && publicSettings.includes("PLACEHOLDER_ADDRESSES"));
// Footer link sections (Support/Our Company/Login) moved from hardcoded
// per-component arrays to admin-CMS-managed data (see Admin > CMS > Footer,
// GET /cms/footer) so admins can add/edit/reorder/enable-disable sections
// and links without a code change - PublicFooter fetches and renders them
// dynamically, with the old hardcoded content kept only as an offline
// fallback if that fetch fails.
check("public footer fetches its link sections from the CMS", publicFooter.includes("fetchFooterSections") && publicFooter.includes("displayedFooterSections.map") && publicFooter.includes("activeFooterSections.filter(") && !publicFooter.includes("aboutSupportLinks") && !publicFooter.includes("aboutCompanyLinks") && !publicFooter.includes("aboutLoginLinks"));
check("country catalogue pages keep the shared header but omit only their marketing footer", publicFooter.includes('usePathname') && publicFooter.includes('pathname.match(/^\\/tours\\/([^/]+)\\/?$/)') && publicFooter.includes('if (isCountryTourListing) return null'));
check("partner landing pages use complete independently editable public footers", agentPortalLayout.includes("showFooter={false}") && supplierPortalLayout.includes("showFooter={false}") && affiliatePortalLayout.includes("showFooter={false}") && affiliatePortalLanding.includes('portal="affiliate"') && partnerPortalFooter.includes("contentBlockKey") && publicFooter.includes("portalSections") && publicFooter.includes("fetchFooterSections"));
check(
  "partner header sends each role to its dedicated contact desk and exposes a registration CTA",
  partnerPortalHeader.includes('"/supplier-contact#contact-form-section"') &&
    partnerPortalHeader.includes('"/agent-contact#contact-form-section"') &&
    partnerPortalHeader.includes("Join now") &&
    partnerPortalHeader.includes('`${portalPath}/login?tab=register`'),
);
check(
  "agent portal section navigation targets real anchored sections",
  ["overview", "benefits", "how-it-works", "calculator", "documents", "guidelines", "faq", "cta"].every((id) =>
    agentPortalLanding.includes(`id=\"${id}\"`),
  ),
);

const tracker = read("src/components/public/AffiliateReferralTracker.tsx");
check("public pages capture affiliate referral codes", tracker.includes('get("ref")'));
check("affiliate clicks use the backend public tracking endpoint", tracker.includes("/api/affiliates/track/${encodeURIComponent(refCode)}"));
check("duplicate referral clicks are suppressed per browser session", tracker.includes("sessionStorage"));
check("server-tracked short links retain referral attribution without a duplicate click", tracker.includes('get("affiliate_redirect") === "1"') && tracker.includes("window.history.replaceState"));

for (const route of ["forgot-password", "reset-password"]) {
  const layout = read(`src/app/${route}/layout.tsx`);
  check(`${route} uses the shared public header layout`, layout.includes("<PublicLayout>"));
  check(`${route} clears the fixed public header`, layout.includes('className="pt-20"'));
}

const referralLinks = read("src/app/affiliate/referral-links/page.tsx");
// Referral links moved from a client-side "?ref=code" query param appended to
// the destination URL to server-tracked short links (GET /r/{code}, see
// app/routers/affiliate_redirect.py) that record a click + attribution
// server-side before redirecting - the short link embeds the ref_code/alias
// directly in its path instead of as a query param.
check("affiliate links use the server-tracked short link format", referralLinks.includes("/r/${link.custom_alias || link.ref_code}"));
check("affiliate links retain their referral code", referralLinks.includes("link.custom_alias || link.ref_code"));
check("unsupported referral update endpoint is not called", !referralLinks.includes("api.patch"));
check("unsupported referral delete endpoint is not called", !referralLinks.includes("api.delete"));

const affiliateDashboard = read("src/app/affiliate/dashboard/page.tsx");
check("affiliate dashboard uses commission summary API", affiliateDashboard.includes("/commissions`"));
check("affiliate dashboard uses serialized click totals", affiliateDashboard.includes("link.total_clicks"));
check("affiliate dashboard uses converted_at timestamp", affiliateDashboard.includes("c.converted_at"));

for (const page of ["dashboard", "referral-links", "clicks", "conversions", "commissions"]) {
  const source = read(`src/app/affiliate/${page}/page.tsx`);
  check(`${page} requires the provisioned affiliate id`, source.includes("dashboard?.user?.affiliate_id ?? null"));
  check(`${page} does not fall back to the unrelated user id`, !source.includes("dashboard?.user?.id"));
}

// Profile editing moved to a session-scoped self-service endpoint
// (GET/PATCH /affiliates/me - the backend resolves the caller's own
// affiliate row from the auth token) rather than the frontend passing a
// client-held affiliate_id - see CompanyInfoTab.tsx, the same pattern as
// payouts above.
const companyInfoTab = read("src/components/affiliate/profile/CompanyInfoTab.tsx");
check("profile requires the provisioned affiliate id", companyInfoTab.includes('api.get("/affiliates/me")') && companyInfoTab.includes('api.patch("/affiliates/me"'));
check("profile does not fall back to the unrelated user id", !companyInfoTab.includes("dashboard?.user?.id"));

// Payouts (and payout-methods/wallet) moved to session-scoped self-service
// endpoints (GET/POST /affiliate/payouts, /affiliate/payout-methods,
// /affiliate/wallet - see app/routers/affiliate_payouts.py) where the
// backend resolves the caller's own affiliate row from the auth token via
// get_actor_affiliate, rather than the frontend passing a client-held
// affiliate_id - a stronger guarantee than the old pattern since a client
// can no longer influence which affiliate's data it reads by any id it holds.
const payoutsSource = read("src/app/affiliate/payouts/page.tsx");
check("payouts uses session-scoped self-service endpoints", payoutsSource.includes("getAffiliatePayouts") && payoutsSource.includes("getWalletSummary"));
check("payouts does not fall back to the unrelated user id", !payoutsSource.includes("dashboard?.user?.id"));
check("affiliate payout history is read-only while the balance remains visible", payoutsSource.includes("available_balances") && !payoutsSource.includes("requestPayout") && !payoutsSource.includes("Request Payout"));

// Profile self-edit is now a self-service PATCH /affiliates/me (see
// CompanyInfoTab.tsx above) - there is no separate approval-permission gate
// because an affiliate editing their own record needs no special grant.
check("affiliate profile update uses backend PATCH self-service contract", companyInfoTab.includes('api.patch("/affiliates/me"'));
check("affiliate profile sends supported website_url field", companyInfoTab.includes("website_url"));
check("affiliate self-edit has no approval-permission gate blocking it", !companyInfoTab.includes('hasPermission("affiliates.approve")'));

// The affiliate application/registration flow moved from a standalone
// join/affiliate contact-form page into the portal auth flow's register
// panel - see PortalAuthPage.tsx, which really submits via POST
// /auth/register and surfaces a real error state, rather than the old
// join/affiliate page's mailto stub.
const portalAuthPage = read("src/components/public/portal/PortalAuthPage.tsx");
check("affiliate application submits through the real registration endpoint, not a mailto stub", portalAuthPage.includes('"/auth/register"') && !portalAuthPage.includes("mailto:hello@tourvaa.com"));
check("affiliate application surfaces a real failure state if the API call fails", portalAuthPage.includes("catch") && portalAuthPage.includes("setError"));

const imageFormats = read("src/lib/uploads/imageFormats.ts");
const adminAssetUpload = read("src/components/operations/AdminAssetUpload.tsx");
const profileImageUpload = read("src/components/ui/ProfileImageUpload.tsx");
const supplierDocuments = read("src/components/supplier/profile/DocumentsTab.tsx");
const supplierVehicles = read("src/components/supplier/profile/VehiclesTab.tsx");
const agentDocuments = read("src/components/agent/profile/VerificationDocumentsTab.tsx");
check("shared image uploads accept AVIF", imageFormats.includes("image/avif") && imageFormats.includes(".avif"));
check("admin asset uploads preview and explain AVIF", adminAssetUpload.includes("avif") && adminAssetUpload.includes("IMAGE_AND_PDF_FORMAT_LABEL"));
check("admin asset uploads allow Cloudinary time for 10MB images and PDFs", adminAssetUpload.includes("ASSET_UPLOAD_TIMEOUT_MS = 180_000") && adminAssetUpload.includes("timeout: ASSET_UPLOAD_TIMEOUT_MS"));
check("profile image uploads use shared AVIF formats", profileImageUpload.includes("IMAGE_ACCEPT") && profileImageUpload.includes("IMAGE_FORMAT_LABEL"));
check("supplier and agent uploads share AVIF acceptance", [supplierDocuments, supplierVehicles, agentDocuments].every((source) => source.includes("imageFormats")));

const notificationInbox = read("src/components/ui/NotificationInbox.tsx");
const notificationAdmin = read("src/app/admin/notifications/page.tsx");
const notificationWorker = read("public/sw.js");
const bookingMessageThread = read("src/components/messaging/BookingMessageThread.tsx");
// NotificationInbox no longer loads exactly once: a 20s visibility-gated poll
// plus focus/visibilitychange listeners were added so the bell stays dependable
// when Web Push is unavailable. The guarantees that still matter are the
// in-flight de-duplication, the per-user cache, and that the timer is torn down
// and is not a tight loop.
check(
  "header notifications de-duplicate requests and poll only when visible",
  notificationInbox.includes("inboxCache") &&
    notificationInbox.includes("inboxRequests") &&
    notificationInbox.includes('document.visibilityState === "visible"') &&
    notificationInbox.includes("window.setInterval(refreshWhenVisible, 20_000)") &&
    notificationInbox.includes("window.clearInterval(timer)"),
);
check("admin notifications no longer poll on a timer", !notificationAdmin.includes("setInterval") && !notificationAdmin.includes("POLL_INTERVAL_MS"));
check("notification refresh is driven by explicit app and push events", [notificationInbox, notificationAdmin].every((source) => source.includes("NOTIFICATION_REFRESH_EVENT") && source.includes("isNotificationPushMessage")));
check("push worker tells open pages when a notification arrives", notificationWorker.includes("client.postMessage") && notificationWorker.includes("tourvaa:notification-received"));
check("notifications retain entity ids and safe direct actions", notificationInbox.includes("ENTITY_LABELS") && notificationInbox.includes("booking_id") && notificationInbox.includes("Booking #") && notificationWorker.includes("view_details") && notificationWorker.includes("entityType") && notificationWorker.includes("bookingId"));
check("admin notification clicks recover safe entity routes", notificationInbox.includes("function notificationPath") && notificationInbox.includes("window.location.pathname.startsWith('/admin')") && notificationInbox.includes("/admin/bookings/") && notificationInbox.includes("detailRoutes"));
check("booking messages recover drafts and queue only explicit offline sends", bookingMessageThread.includes("booking-message-draft") && bookingMessageThread.includes("booking-message-queue") && bookingMessageThread.includes('window.addEventListener("online"') && bookingMessageThread.includes("flushQueuedMessages") && bookingMessageThread.includes("crypto.randomUUID"));

console.log(`\nOverall flow: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
