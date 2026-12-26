/** Supplier journey contract checks. No server required. */
import { existsSync, readFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Normalise CRLF so multi-line needles match regardless of the checkout's line endings.
const read = (path) => readFileSync(resolve(root, path), "utf8").replace(/\r\n/g, "\n");
const backendRoot = [
  process.env.TOURVAA_BACKEND_ROOT,
  resolve(root, "../tourvaa-admin-backend"),
  resolve(root, "../backend"),
].filter(Boolean).find((path) => existsSync(path));
if (!backendRoot) throw new Error("Tourvaa backend not found; set TOURVAA_BACKEND_ROOT");
const readBackend = (path) => readFileSync(resolve(backendRoot, path), "utf8");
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

console.log("\n=== Supplier Portal Flow ===\n");

// The former /join/supplier landing page was removed (project status T19):
// supplier signup now lives in the supplier portal's own auth page, which shows
// the inline RegisterPanel instead of navigating to a separate marketing page.
const register = read("src/app/(public)/register/page.tsx");
check(
  "public registration is traveller-only and points partners at their own portals",
  register.includes("Traveller (customer) accounts only") &&
    register.includes("/agent-portal/login") &&
    register.includes("/supplier-portal/login"),
);

const supplierPortal = read("src/app/supplier-portal/login/page.tsx");
const supplierLayout = read("src/app/supplier/layout.tsx");
const sidebarComponent = read("src/components/layout/Sidebar.tsx");
check(
  "Supplier policy links open in protected new tabs",
  supplierLayout.includes('{ href: "/supplier-terms", icon: FileCheck, label: "Terms & Conditions", section: "Policies", target: "_blank", rel: "noopener noreferrer" }') &&
    supplierLayout.includes('{ href: "/supplier-privacy", icon: FileCheck, label: "Privacy Policy", section: "Policies", target: "_blank", rel: "noopener noreferrer" }') &&
    sidebarComponent.includes("target={item.target}") &&
    sidebarComponent.includes("rel={item.rel}"),
);
const supplierLanding = read("src/app/supplier-portal/page.tsx");
check(
  "supplier earnings estimator calculates from the displayed currency amount",
  supplierLanding.includes('import { useCurrency } from "@/hooks/useCurrency"') &&
    supplierLanding.includes('const { convert, formatExact, outputCode } = useCurrency()') &&
    supplierLanding.includes('const calculatorCurrency = outputCode("USD")') &&
    supplierLanding.includes('Average Price per Person ({calculatorCurrency})') &&
    supplierLanding.includes('const displayedTicketPrice = Math.round(convert(avgTicketPrice, "USD") * 100) / 100') &&
    supplierLanding.includes('const grossSales = monthlyGuests * displayedTicketPrice') &&
    ["displayedTicketPrice", "netEarnings", "grossSales", "annualEarnings"].every((amount) => supplierLanding.includes(`calculatorMoney(${amount})`)),
);
const supplierEarnings = read("src/app/supplier/earnings/page.tsx");
check(
  "empty supplier earnings use the active header currency instead of a hard-coded USD fallback",
  supplierEarnings.includes("const { code: activeCurrency, formatRecord: money } = useCurrency()") &&
    supplierEarnings.includes("selectedCurrency ?? currencies[0] ?? activeCurrency") &&
    supplierEarnings.includes("payouts.map((payout) => (payout.currency || \"\").toUpperCase())"),
);
check(
  "supplier portal keeps its own inline registration tab (no registerHref override)",
  supplierPortal.includes("registerNamePlaceholder") && !supplierPortal.includes("registerHref"),
);

const bookingList = read("src/app/supplier/bookings/page.tsx");
check("booking filter uses backend booking-status, supplier-decision, and cancellation contracts", bookingList.includes("params.booking_status = selected.booking_status") && bookingList.includes("params.supplier_acceptance_status = selected.supplier_acceptance_status") && bookingList.includes("params.cancellation_source = selected.cancellation_source"));
check("supplier booking filters and columns use supplier terminology", ["Awaiting My Decision", "Cancelled by Supplier", "Cancelled by Tourvaa", "Supplier Payment Status"].every((label) => bookingList.includes(label)));
check("supplier list remains scoped through authenticated bookings API", bookingList.includes('api.get("/bookings"'));
check("supplier decision status is filterable", bookingList.includes("pending_supplier_acceptance"));
check("booking summary cards use server-wide status counts", bookingList.includes("status_counts") && bookingList.includes("statusCounts.ongoing"));
check("dashboard booking links apply their status filter", bookingList.includes('new URLSearchParams(window.location.search).get("status")'));

const dashboard = read("src/app/supplier/dashboard/page.tsx");
check("dashboard exposes recoverable partial-load errors", dashboard.includes("Promise.allSettled") && dashboard.includes("setError(") && dashboard.includes("Retry"));
check("dashboard excludes reserved ledger rows from available payout", dashboard.includes('=== "reserved"') && dashboard.includes('["pending", "partial"]'));
check("dashboard loads supplier-scoped tour totals instead of missing summary fields", dashboard.includes('api.get("/tours", { params: { limit: 1 } })') && dashboard.includes('status: "published"'));
check("dashboard shows the post-completion payout eligibility without a request action", dashboard.includes("Next payout eligibility") && dashboard.includes("function payoutEligibilityLabel") && dashboard.includes("Earnings become eligible 7 days after tour completion") && !dashboard.includes("Request Payout"));
check("dashboard highlights bookings awaiting supplier decisions", dashboard.includes("Booking decisions are waiting") && dashboard.includes("/supplier/bookings?status=pending_supplier_acceptance"));
check("dashboard retains date-range and status filtering", dashboard.includes("<DateRangePicker") && dashboard.includes("bookingParams.booking_status = filters.status"));
check("dashboard provides loading and filtered empty states", dashboard.includes("BookingSkeleton") && dashboard.includes("No bookings match these filters"));

const bookingDetail = read("src/app/supplier/bookings/[id]/page.tsx");
const bookingService = readBackend("app/services/bookings.py");
check("supplier assignment creates both an in-app notification and durable email delivery", bookingService.includes("def _notify_supplier_booking_assigned") && bookingService.includes('notification_type="supplier_booking_assigned"') && bookingService.includes('_notify_supplier_booking_assigned(db, booking, event="booking_created")') && bookingService.includes('_notify_supplier_booking_assigned(db, booking, event="supplier_assigned")'));
check("supplier dashboard action count cannot be zero when a visible booking needs a decision", dashboard.includes("awaiting_action_count") && dashboard.includes("visibleAwaitingAction") && dashboard.includes("Math.max("));
check("supplier can accept pending supplier requests without agent settlement details", bookingDetail.includes('v === "pending_supplier_acceptance"') && bookingDetail.includes("Accept Booking") && bookingDetail.includes("Decline") && !bookingDetail.includes("paymentReady"));
check(
  "supplier booking detail masks agent reservation payment state before rendering actions",
  bookingService.includes('data = _hide_agent_reservation_payment_from_supplier(_supplier_safe(data, booking), booking)') &&
    bookingService.includes('data["booking_status"] = (') &&
    bookingService.includes('"pending_supplier_acceptance"'),
);
check("decline includes a required reason", bookingDetail.includes('{ reason: declineReason }'));
check("supplier cancellation confirms the applicable liability", ["supplier_cancellation_terms", "Confirm booking cancellation", "no cancellation charge", "liability_percentage", "Yes, continue"].every((text) => bookingDetail.includes(text)));
check("supplier withdrawal stays internal to Tourvaa", bookingDetail.includes("awaiting internal supplier reassignment") && !bookingDetail.includes("Booking cancelled. Customer has been notified."));
check("submitted supplier withdrawal returns to the supplier booking queue", bookingDetail.includes('router.replace("/supplier/bookings")'));
check("supplier acceptance status is displayed", bookingDetail.includes("Supplier Decision"));
check("supplier booking messages use the unified Admin conversation thread", bookingDetail.includes("getSupplierBookingConversationForBooking(bookingId)") && bookingDetail.includes("replySupplierBookingConversation(thread.id"));
check("supplier booking message errors show the API detail", bookingDetail.includes("response?.data?.detail") && bookingDetail.includes("toast.error(message || \"Could not send message.\")"));
check("accept endpoint is connected", bookingDetail.includes("/accept"));
check("decline endpoint is connected", bookingDetail.includes("/decline"));
check("supplier can move confirmed tours to ongoing", bookingDetail.includes("/ongoing") && bookingDetail.includes("Start Tour"));
check("only ongoing tours show the completion action", bookingDetail.includes("isOngoing") && bookingDetail.includes("Mark Completed"));
check(
  "supplier cannot postpone or resume a tour",
  !bookingDetail.includes('"/postpone"') &&
    !bookingDetail.includes("Resume Tour") &&
    bookingDetail.includes("contact Tourvaa support for the next steps"),
);
const tourWizardActions = read("src/components/tours/TourWizard.tsx");
check(
  "tour submission and withdrawal show the API error detail",
  tourWizardActions.includes('api.post(`/tours/${tourId}/submit-for-approval`)') &&
    tourWizardActions.includes('api.post(`/tours/${tourId}/withdraw`)') &&
    tourWizardActions.includes('getApiErrorMessage(error, "Could not submit for approval.")') &&
    tourWizardActions.includes('getApiErrorMessage(error, "Could not withdraw the submission. Please try again.")'),
);
const portalAuth = read("src/components/public/portal/PortalAuthPage.tsx");
check(
  "supplier registration accepts every phone-country even when it is absent from the admin geo catalogue",
  portalAuth.includes("country_id: selectedCountry?.id") &&
    !portalAuth.includes('return setError("Select a valid country.")') &&
    !portalAuth.includes('return setError("Countries are still loading. Please try again.")'),
);
check(
  "supplier verification checklist marks required documents red and optional documents green",
  ["Business Registration Certificate", "Relevant Operating Licence", "Public Liability Insurance Certificate", "Tourism Accreditation", "Industry Certification", "Safety Certification", "Other Licences", "Additional Supporting Documents"].every((label) => supplierLanding.includes(label)) &&
    supplierLanding.includes('const REQUIRED_SUPPLIER_DOCUMENT_TITLES = new Set([\n  "Business Registration Certificate",\n]);') &&
    ["REQUIRED_SUPPLIER_DOCUMENT_TITLES", 'badge: required ? "MANDATORY" : "OPTIONAL"', '"bg-red-50 text-red-700 border-red-300"', '"bg-emerald-50 text-emerald-700 border-emerald-300"'].every((value) => supplierLanding.includes(value)) &&
    supplierLanding.includes('href="/supplier-contact#contact-form-section"'),
);
const contactPage = read("src/app/(public)/contact/page.tsx");
check(
  "supplier desk opens supplier-specific onboarding questions instead of booking questions",
  contactPage.includes('context === "supplier"') &&
    contactPage.includes("Do you already have a supplier account?") &&
    contactPage.includes("Supplier Verification Documents") &&
    contactPage.includes("Send Message to Supplier Desk"),
);
const supplierDocuments = read("src/components/supplier/profile/DocumentsTab.tsx");
const supplierOnboarding = read("src/app/supplier/onboarding/page.tsx");
check(
  "supplier document uploads clearly identify mandatory and optional requirements",
  supplierDocuments.includes("required: false") &&
    supplierDocuments.includes("Transport Authority Licence or Passenger Service Licence") &&
    supplierDocuments.includes("docTypes.filter((type) => type.required)") &&
    supplierDocuments.includes('required ? "Mandatory" : "Optional"') &&
    supplierDocuments.includes("Upload every document marked"),
);
check(
  "supplier onboarding checklist renders document review status from each uploaded record",
  supplierOnboarding.includes('status === "approved"') &&
    supplierOnboarding.includes('status === "verified"') &&
    supplierOnboarding.includes('status === "pending" || status === "submitted"') &&
    supplierOnboarding.includes('status === "rejected"') &&
    supplierOnboarding.includes('required ? "Required" : "Optional"') &&
    supplierOnboarding.includes('label: "Uploaded", className: "text-blue-700"'),
);
check("supplier portal mounts the shared language translator", supplierLayout.includes("ElfsightTranslator") && supplierLayout.includes("<ElfsightTranslator />"));
check(
  "supplier booking details show net payable, payment status and payment date without gross or commission rows",
  ["Supplier Net Payable", "Supplier Payment Status", "Supplier Payment Date"].every((label) => bookingDetail.includes(`label="${label}"`)) &&
    ["Supplier Gross Amount", "Commission to Tourvaa", "Commission Amount"].every((label) => !bookingDetail.includes(label)),
);

const tours = read("src/app/supplier/tours/page.tsx");
const tourCreate = read("src/app/supplier/tours/create/page.tsx");
const tourEdit = read("src/app/supplier/tours/[id]/edit/page.tsx");
const preview = read("src/app/supplier/tours/[id]/preview/page.tsx");
// Admin and supplier tour create/edit are now thin wrappers around the
// shared TourWizard component (<TourWizard role="supplier" .../>), so the
// step/tab/header assertions below target TourWizard.tsx, not the wrappers.
const tourWizard = read("src/components/tours/TourWizard.tsx");
check("tour cards use private supplier preview", tours.includes("/supplier/tours/${tour.id}/preview"));
check("tour list supports search and every publishing state", tours.includes("pending_approval") && tours.includes("rejected") && tours.includes("params.search = debouncedSearch"));
check("tour list surfaces submission errors", tours.includes("setActionError") && tours.includes("could not be submitted"));
check("tour cards display their cover media", tours.includes("banner_image") && tours.includes("mediaUrl(tour.banner_image)"));
check("supplier create/edit pages use the shared TourWizard", tourCreate.includes("<TourWizard") && tourEdit.includes("<TourWizard"));
check("tour creation has guided progress and review", tourWizard.includes("WizardSideStepper") && read("src/components/tours/wizard/steps.ts").includes("Review & Submit"));
check("tour edit retains all structured editing tabs", ["Overview", "Highlights", "Itinerary", "Inclusions", "Gallery", "Pricing", "Calendar"].every((tab) => tourWizard.includes(tab)));
check("tour edit links to private preview", tourWizard.includes("/preview") && tourWizard.includes("Preview"));
check(
  "admin and supplier tour builders use the same shared design system",
  tourWizard.includes("TourWorkspaceHeader") &&
    tourWizard.includes("TourWorkspaceContent") &&
    tourWizard.includes("WizardSideStepper"),
);
check(
  "supplier tour sections support explicit step completion",
  tourWizard.includes("visitedSteps") &&
    tourWizard.includes("selectStep") &&
    tourWizard.includes("useStepCompletion") &&
    tourWizard.includes('basePath = isSupplier ? "/supplier/tours"'),
);
const sharedTourForm = read("src/components/cms/TourFormPage.tsx");
check(
  "supplier edit uses the complete shared tour details form",
  tourEdit.includes('role="supplier"') &&
    tourWizard.includes("TourFormPage") &&
    ["Currency", "Media", "Subcategories", "SEO"].every((section) => sharedTourForm.includes(section)),
);
check(
  "supplier assignment and publishing status stay protected",
  sharedTourForm.includes("disabled={isSupplier}") &&
    sharedTourForm.includes("tour remains assigned to your supplier account") &&
    sharedTourForm.includes("current publishing status is preserved"),
);
check(
  "supplier tour form uses permitted category lookups",
  sharedTourForm.includes('api.get("/tours/categories"') &&
    sharedTourForm.includes('api.get("/public/subcategories")') &&
    sharedTourForm.includes("if (isSupplier)"),
);
check(
  "supplier tour form exposes required taxonomy and saves the selected values",
  sharedTourForm.includes('title="Overview & Descriptions"') &&
    sharedTourForm.includes('title="Location & Destination"') &&
    sharedTourForm.includes('title="Tour Category"') &&
    sharedTourForm.includes('title="Subcategories"') &&
    sharedTourForm.includes('payload[key] = form[key]?.trim() ?? ""') &&
    sharedTourForm.includes('active_only: true') &&
    sharedTourForm.includes('api.get("/public/subcategories")') &&
    sharedTourForm.includes('subcategory.category_id === categoryId') &&
    sharedTourForm.includes('newErrors.category_id = "Please select a tour category."') &&
    sharedTourForm.includes('payload.category_id = form.category_id ? Number(form.category_id) : null') &&
    sharedTourForm.includes('payload.subcategory_ids = selectedSubcategoryIds') &&
    sharedTourForm.includes("keepDirtyValues: true") &&
    !sharedTourForm.includes("hydratedInitialDataKeyRef") &&
    !sharedTourForm.includes("hasLocalEditsRef"),
);
check(
  "supplier Steps 01 and 02 hide the long pending-review warning",
  sharedTourForm.includes('!(isSupplier && (sections.includes("basic-core") || sections.includes("location")))') &&
    tourWizard.includes('!(isSupplier && (activeKey === "basic" || activeKey === "location"))'),
);
check(
  "supplier edit reuses its loaded tour record in the shared form",
  tourWizard.includes("initialData={tour ?? undefined}") &&
    sharedTourForm.includes("if (!tourId || initialData) return"),
);
check("preview uses backend tour field names", preview.includes("price_start_per_person") && preview.includes("banner_image"));
check("preview loads structured tour sections", preview.includes("/highlights") && preview.includes("/inclusions") && preview.includes("/exclusions"));
const tourItems = read("src/components/tours/TourItemsTab.tsx");
check("supplier inclusion and exclusion editor does not expose an icon URL field", !tourItems.includes('name="icon"'));

const messages = read("src/app/supplier/messages/page.tsx");
const portalMessageThread = read("src/components/messaging/PortalMessageThread.tsx");
const messagingService = read("src/lib/api/services/messagingService.ts");
check("supplier message history is connected", messages.includes('PortalMessageThread portal="supplier"') && portalMessageThread.includes("getOwnConversation(portal)") && messagingService.includes('supplier: "/supplier/messages"'));
check("supplier support compose is connected", portalMessageThread.includes("sendOwnMessage(portal") && messagingService.includes("api.post(OWN_MESSAGES_PATH[portal]"));
check(
  "supplier messages route booking communication directly to the customer or agent",
  messages.includes('PortalMessageThread portal="supplier"') &&
    !messages.includes("Tourvaa manages all customer and agent communication.") &&
    messagingService.includes("initiator <-> supplier"),
);

const payouts = read("src/app/supplier/payouts/page.tsx");
check("payout payload omits unsupported bank fields", !payouts.includes("bank_name:") && !payouts.includes("account_number:"));
check("supplier payout history is read-only and shows the post-completion eligibility schedule", payouts.includes("Next payout eligibility") && payouts.includes("Earnings become eligible 7 days after tour completion") && !payouts.includes("Request Payout") && !payouts.includes('api.post("/supplier-payouts"'));
const homeExtraSections = read("src/components/public/home/HomeExtraSections.tsx");
check("published Adventure Tours appear in an automatic homepage carousel", homeExtraSections.includes("AUTOMATIC_ADVENTURE_SECTION_ID") && homeExtraSections.includes("Adventure Tours") && homeExtraSections.includes("fetchPublicCategories"));

const documents = read("src/components/supplier/profile/DocumentsTab.tsx");
check("supplier documents expose retryable loading failures", documents.includes("Documents could not be loaded") && documents.includes("Retry"));

const supplierProfile = read("src/components/supplier/profile/CompanyInfoTab.tsx");
const supplierBilling = read("src/components/supplier/profile/BankAndInvoicingTab.tsx");
const supplierVehicles = read("src/components/supplier/profile/VehiclesTab.tsx");
const supplierProfilePage = read("src/app/supplier/profile/page.tsx");
const adminSupplierDetail = read("src/app/admin/suppliers/[id]/page.tsx");
const tourPricing = read("src/components/tours/TourPricingTab.tsx");
check(
  "supplier business years are persisted in business information",
  supplierProfile.includes("years_in_business: parseInt(form.years_in_operation) || 0"),
);
check(
  "supplier profile collects locked bank, accounts, and billing details",
  supplierBilling.includes("Bank Details") &&
    supplierBilling.includes("Invoicing & Accounts Details") &&
    supplierBilling.includes("Business Billing Address") &&
    supplierBilling.includes("bank_details_locked") &&
    supplierBilling.includes("Use Primary Contact"),
);
check(
  "supplier can view and change the operating currency in company details",
  supplierProfile.includes("Operating Currency") &&
    supplierProfile.includes("<CurrencySelect") &&
    supplierProfile.includes("Existing tour-price amounts are not converted automatically"),
);
check(
  "supplier profile advances through each module only after its successful save",
  supplierProfilePage.includes('onSaved={() => advanceToNextTab("company")}') &&
    supplierProfilePage.includes('onSaved={() => advanceToNextTab("billing")}') &&
    supplierProfilePage.includes('onSaved={() => advanceToNextTab("vehicles")}') &&
    supplierProfilePage.includes('onVerificationSubmitted={() => advanceToNextTab("documents")}') &&
    supplierProfile.includes("onSaved?.()") &&
    supplierBilling.includes("onSaved?.()") &&
    supplierVehicles.includes("onSaved?.()") &&
    documents.includes("onVerificationSubmitted?.()"),
);
check(
  "new vehicle form accepts documents and exterior or interior photos before creation",
  ["Fitness Certificate", "Insurance Certificate", "Exterior Photos", "Interior Photos"].every((label) => supplierVehicles.includes(label)) &&
    supplierVehicles.includes("uploadPendingFiles(vehicleId)") &&
    supplierVehicles.includes('api.post(`/suppliers/me/vehicles/${vehicleId}/photos`') &&
    supplierVehicles.includes("MAX_VEHICLE_PHOTOS"),
);
check(
  "supplier onboarding excludes the obsolete business-info approval status",
  supplierOnboarding.includes('HIDDEN_BUSINESS_INFO_KEYS = new Set(["approval_status"])') &&
    supplierOnboarding.includes("!HIDDEN_BUSINESS_INFO_KEYS.has(key)"),
);
check(
  "supplier onboarding confirms completed required-document verification without implying features remain locked",
  supplierOnboarding.includes("allRequiredDocumentsApproved") &&
    supplierOnboarding.includes("All required verification documents are approved.") &&
    !supplierOnboarding.includes("unlock all operational features"),
);
check(
  "tour editor no longer exposes or submits checkout tax and service fees",
  !sharedTourForm.includes("tax_percentage") &&
    !sharedTourForm.includes("service_fee"),
);
check(
  "supplier tour editor excludes the SEO step and preserves SEO metadata on other saves",
  tourWizard.includes('WIZARD_STEPS.filter((step) => step.id !== "seo")') &&
  tourWizard.includes("steps={wizardSteps}") &&
  sharedTourForm.includes("const metadataFields = isSupplier") &&
    sharedTourForm.includes("if (!isSupplier) {") &&
    sharedTourForm.includes("payload.open_graph_image"),
);
check(
  "admin supplier detail exposes registration contact and business address",
  adminSupplierDetail.includes("Company & Legal Identity") &&
    adminSupplierDetail.includes("Registered Business Address") &&
    adminSupplierDetail.includes("Primary Account Signatory") &&
    adminSupplierDetail.includes("Years in Operation"),
);
check(
  "supplier pricing distinguishes the offer price from the post-commission payout",
  tourPricing.includes("Your offer price to TourVaa - adult") &&
  tourPricing.includes("Your offer price to TourVaa - child") &&
  tourPricing.includes("You will receive (adult)") &&
  tourPricing.includes("You will receive (child)"),
);
check(
  "supplier pricing displays and edits legacy slabs in the operating currency",
  tourPricing.includes("useCurrency") && tourPricing.includes("convert(slab.adult_price, slab.currency)") && tourPricing.includes("outputCode(slab.currency || \"USD\")"),
);
check(
  "pricing table identifies adult and child amounts as per-person values",
  tourPricing.includes("Adult (each)") && tourPricing.includes("Child (each)"),
);
const tourForm = read("src/components/cms/TourFormPage.tsx");
const tourService = readBackend("app/services/tours.py");
const cmsService = readBackend("app/services/cms.py");
check(
  "supplier operating currency is authoritative for tours and pricing slabs",
  cmsService.includes('payload["currency"] = supplier.currency.strip().upper()') &&
    tourService.includes("_apply_tour_currency") &&
    !tourService.includes("_normalize_pricing_to_usd"),
);
check("supplier tour media accepts a clearly labelled itinerary and trip-notes PDF", tourForm.includes("Itinerary PDF (Trip Notes)"));
const assetUpload = read("src/components/operations/AdminAssetUpload.tsx");
check("public tour media is explicitly routed to the public-only Cloudinary tour folder", tourForm.includes('assetScope="tour"') && assetUpload.includes('form.append("scope", assetScope)'));
const itineraryEditor = read("src/components/tours/TourItineraryTab.tsx");
check(
  "itinerary days provide carousel-image uploads that persist cleanly",
  itineraryEditor.includes("Itinerary carousel images") &&
    itineraryEditor.includes("Add carousel image") &&
    itineraryEditor.includes('kind="image"') &&
    itineraryEditor.includes("images: (editing.images ?? []).filter(Boolean)"),
);
check("supplier can open and copy the Cloudinary itinerary PDF link from the media editor", assetUpload.includes("Open PDF") && assetUpload.includes("Copy Cloudinary link") && assetUpload.includes("navigator.clipboard.writeText") && assetUpload.includes("href={value}"));
const publicTourDetail = read("src/components/public/TourDetailExperience.tsx");
check(
  "supplier-entered language and tour pace remain visible once in Tour Style",
  publicTourDetail.includes("const tourPace = tour.overview?.tour_pace?.trim() || \"\"") &&
    publicTourDetail.includes("(guideStyle || tour.tour_language) && (") &&
    publicTourDetail.includes('title="Tour pace" value={tourPace}') &&
    publicTourDetail.includes('["Relaxed", "Moderate", "Fast"][currentStepIndex]') &&
    !publicTourDetail.includes("fallbackPool"),
);
const tourStyleGuide = read("src/components/tours/TourStyleGuideSection.tsx");
const tourOverviewEditor = read("src/components/tours/TourOverviewTab.tsx");
check(
  "tour pace and physical rating are edited only in tour style and guide style",
  tourStyleGuide.includes("Tour pace") &&
    tourStyleGuide.includes("Physical rating") &&
    !tourOverviewEditor.includes('update("physical_rating"') &&
    !tourOverviewEditor.includes('{field("tour_pace"'),
);
check(
  "shared Basic Information hides the one-traveller price previews and still submits the tour currency",
  !tourForm.includes("Your price (1 pax)") &&
    !tourForm.includes("Storefront price (1 pax)") &&
    tourForm.includes('payload.currency = form.currency || "USD"'),
);
check("TourVaa storefront discounts reduce the admin profit preview", tourPricing.includes("calculateAdminPricingPreview(") && tourPricing.includes("netProfit: adultProfit") && read("src/lib/tours/adminPricingPreview.ts").includes("const netProfit = money(customerPrice - supplierPayout)") && tourPricing.includes("deducted from TourVaa profit"));
const tourDiscounts = read("src/components/tours/TourDiscountsTab.tsx");
check(
  "discount editor blocks overlapping date windows inside the modal for the same owner",
  tourDiscounts.includes("dateRangesOverlap") &&
    tourDiscounts.includes("These dates overlap the active") &&
    tourDiscounts.includes("error={errors.start_date}") &&
    tourDiscounts.includes("overlaps an active discount"),
);

const commissionTab = read("src/components/supplier/profile/CommissionTab.tsx");
check(
  "supplier profile shows its agreed commission or the current platform rate without an editable basic tier",
  commissionTab.includes("Agreed commission rate") &&
    commissionTab.includes('api.get("/settings/public")') &&
    commissionTab.includes("supplier_commission_percentage") &&
    commissionTab.includes("const effectiveRate = hasSupplierRate ? profile.commission_percentage : platformRate") &&
    commissionTab.includes("no separate basic commission") &&
    commissionTab.includes("supplier-editable commission tier"),
);
check(
  "supplier profile shows the marketplace pricing agreement",
  commissionTab.includes("Supplier Terms &amp; Conditions") && commissionTab.includes("Tourvaa may apply storefront markup"),
);

const supplierInnerPages = [
  bookingList,
  bookingDetail,
  tours,
  tourCreate,
  tourEdit,
  preview,
  read("src/app/supplier/earnings/page.tsx"),
  payouts,
  messages,
  read("src/app/supplier/profile/page.tsx"),
];
check("supplier inner pages share the upgraded page shell", supplierInnerPages.every((page) => page.includes("SupplierPageShell")));
check(
  "supplier inner pages share consistent page headers",
  supplierInnerPages.every((page) => page.includes("SupplierPageHeader") || page.includes("TourWorkspaceHeader") || page.includes("<TourWizard")),
);

console.log(`\nSupplier flow: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
