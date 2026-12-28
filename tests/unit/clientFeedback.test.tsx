import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Countries from "@/components/public/home/CountriesWorthExploringSection";
import Guide from "@/components/admin/cms/CountryDestinationInfoPanel";
import ContactPage from "@/app/(public)/contact/page";
import ContactPageEditor from "@/components/admin/cms/ContactPageEditor";
import Profile from "@/app/affiliate/profile/page";
import CommissionConsentModal from "@/components/portal/CommissionConsentModal";
import { RecordedPaymentStatus } from "@/components/bookings/RecordedPaymentStatus";

const { get, post, put, scroll } = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), scroll: vi.fn(),
}));
vi.mock("@/components/public/contact/OfficesWorldMap", async (original) => ({
  ...await original<typeof import("@/components/public/contact/OfficesWorldMap")>(),
  default: () => null,
}));
vi.mock("@/providers/PublicSettingsProvider", () => ({ usePublicSettings: () => ({ supportEmail: "support@example.test" }) }));
vi.mock("@/components/ui/CountryPhoneInput", () => ({ default: ({ helpText }: { helpText?: string }) => <p>{helpText}</p> }));
vi.mock("@/lib/api/client", () => ({ default: { get, post, put } }));
vi.mock("@/hooks/useToast", () => {
  const toast = { success: vi.fn(), error: vi.fn() };
  return { useToast: () => toast };
});
vi.mock("@/components/affiliate/profile/CompanyInfoTab", () => ({ default: () => null }));
let finishUpload: (url: string) => void;
vi.mock("@/components/operations/AdminAssetUpload", () => ({
  default: ({ onChange, onUploadingChange }: { onChange: typeof finishUpload; onUploadingChange: (busy: boolean) => void }) =>
    <button onClick={() => {
      onUploadingChange(true);
      finishUpload = (url) => { onChange(url); onUploadingChange(false); };
    }}>Start upload</button>,
}));
vi.mock("@/components/public/home/useAutoSlide", () => ({ useAutoSlide: () => ({ notifyInteraction: vi.fn() }) }));
vi.mock("@/components/public/home/smoothScrollTo", () => ({ smoothScrollTo: scroll }));
vi.mock("@/components/public/home/useSectionCopy", () => ({ useSectionCopy: () => ({}), text: (_: unknown, value: string) => value }));
vi.mock("@/lib/api/publicClient", async (original) => ({
  ...await original<typeof import("@/lib/api/publicClient")>(),
  fetchContentBlock: async (key: string) => ({ data: key === "contact_page_form" ? {
    title: "Plan a journey", name_hint: "Enter traveller name", button: "Send my inquiry",
    phone_help: "Choose a dial code", topic_general: "Trip advice", topic_booking: "Manage a trip",
  } : {} }),
  fetchPublicCountries: async () => [],
  fetchPopularDestinations: async () => Array.from({ length: 9 }, (_, i) => ({
    title: "Country " + (9 - i), sort_order: 9 - i, id: i + 1,
  })),
}));

it("loads and saves Singapore at the same configured URL and version", async () => {
  const path = "/cms/content-blocks/country_info_sg";
  get.mockResolvedValue({ data: { data: { data: { country_name: "Singapore", hero_image: "/storage/sg.jpg" }, version: 7 } } });
  put.mockResolvedValue({ data: { data: { version: 8 } } });
  render(<Guide selectedCountryName="Singapore" selectedCountrySlug="sg"
    countryOptions={[{ name: "Singapore", slug: "sg", code: "SG", id: 3 }]} countriesLoading={false} />);
  const save = await screen.findByRole("button", { name: "Save country guide changes" });
  expect(get).toHaveBeenCalledWith(path);
  fireEvent.click(save);
  await waitFor(() => expect(put).toHaveBeenCalledWith(path, {
    data: expect.objectContaining({ country_slug: "sg", hero_image: "/storage/sg.jpg" }), expected_version: 7,
  }));
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  expect(put).toHaveBeenLastCalledWith(path, expect.objectContaining({ expected_version: 8 }));
});

it("retries failed guide loads and keeps edits made during an image upload", async () => {
  get.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValueOnce({
    data: { data: { data: { hero_title: "Saved guide" }, version: 9 } },
  });
  render(<Guide selectedCountryName="Singapore" selectedCountrySlug="sg"
    countryOptions={[{ name: "Singapore", slug: "sg", code: "SG", id: 3 }]} countriesLoading={false} />);
  const retry = await screen.findByRole("button", { name: "Retry loading guide" });
  expect(screen.queryByRole("button", { name: "Save country guide changes" })).toBeNull();
  fireEvent.click(retry);
  fireEvent.click(await screen.findByText("Start upload"));
  expect(screen.getByRole("button", { name: "Save country guide changes" })).toBeDisabled();
  fireEvent.change(screen.getByDisplayValue("Saved guide"), { target: { value: "New title" } });
  act(() => finishUpload("/storage/new.jpg"));
  fireEvent.click(screen.getByRole("button", { name: "Save country guide changes" }));
  expect(put).toHaveBeenLastCalledWith("/cms/content-blocks/country_info_sg", {
    data: expect.objectContaining({ hero_title: "New title", hero_image: "/storage/new.jpg" }), expected_version: 9,
  });
  await waitFor(() => expect(screen.getByRole("button", { name: "Save country guide changes" })).toBeEnabled());
});

it("shows nine ordered cards and wraps both arrows even without country metadata", async () => {
  const { container } = render(<Countries />);
  await screen.findByRole("link", { name: "Explore Country 9 tours" });
  const cards = container.querySelectorAll("[data-country-card]");
  expect(cards).toHaveLength(9);
  expect(cards[0]).toHaveTextContent("Country 1");
  const rail = cards[0].parentElement!;
  Object.defineProperties(rail, { scrollWidth: { value: 1000 }, clientWidth: { value: 400 } });
  fireEvent.click(screen.getByRole("button", { name: "Previous countries" }));
  expect(scroll).toHaveBeenLastCalledWith(rail, 600);
  rail.scrollLeft = 600;
  fireEvent.click(screen.getByRole("button", { name: "Next countries" }));
  expect(scroll).toHaveBeenLastCalledWith(rail, 0);
});

it("shows the affiliate's assigned consent rate without fetching the public default", () => {
  get.mockClear();
  render(<CommissionConsentModal consentRate="7.25" settingsKey="affiliate_default_commission_value"
    acceptEndpoint="/affiliates/me/accept-commission" title="Commission" description="Affiliate rate" onAccepted={vi.fn()} />);
  expect(screen.getByText("7.25%")).toBeInTheDocument();
  expect(get).not.toHaveBeenCalled();
});

it("keeps the rate visible and the verification request pending after reload", async () => {
  const review = { commission_percentage: "7.25", approval_status: "pending", verification_submitted: false };
  get.mockResolvedValue({ data: { data: review } });
  const first = render(<Profile />);
  fireEvent.click(await screen.findByRole("button", { name: "Submit for Verification" }));
  expect(await screen.findByText("Pending Tourvaa Approval")).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith("/affiliates/submit-verification");
  first.unmount();
  review.verification_submitted = true;
  render(<Profile />);
  expect(await screen.findByText("Pending Tourvaa Approval")).toBeInTheDocument();
  expect(screen.getByText(/7.25%/)).toBeInTheDocument();
  expect(screen.queryByText("Submit for Verification")).toBeNull();
  expect(screen.queryByText(/Verification Documents/i)).toBeNull();
});

it("shows the reconciliation status separately for each party", () => {
  render(<RecordedPaymentStatus records={{ agent: { status: "paid", reference: "ABC" }, customer: { status: "pending" } }} />);
  expect(screen.getByText(/Recorded agent payout/)).toHaveTextContent("paid");
  expect(screen.getByText(/Recorded customer payment/)).toHaveTextContent("pending");
  expect(screen.getByText(/Ref. ABC/)).toBeInTheDocument();
});

it("edits both panels together with one Save action", async () => {
  get.mockResolvedValue({ data: { data: { data: { form_title: "Plan a journey", phone_hint: "Call us" }, version: 3 } } });
  put.mockResolvedValue({ data: { data: { version: 4 } } });
  render(<ContactPageEditor />);
  fireEvent.click(screen.getByText("Channels & Form"));
  expect(await screen.findByLabelText("Form heading")).toHaveValue("Plan a journey");
  expect(screen.getByLabelText("Introduction")).toHaveValue("Fill in your journey details below and our team will get back to you promptly.");
  expect(screen.getByLabelText("Submit button")).toHaveValue("Send Message to Concierge");
  expect(screen.getByLabelText("Confirmation heading")).toHaveValue("Message Successfully Dispatched!");
  expect(screen.getByTitle("Live Contact page").getAttribute("src")).toContain("cms_preview=contact_page_inquiry#contact-form-section");
  fireEvent.change(screen.getByLabelText("Phone heading"), { target: { value: "Call today" } });
  fireEvent.change(screen.getByLabelText("General inquiry option"), { target: { value: "Trip advice" } });
  fireEvent.change(screen.getByLabelText("Instructions below phone number"), { target: { value: "Choose a dial code" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(put).toHaveBeenCalledWith("/cms/content-blocks/contact_page_inquiry", {
    data: expect.objectContaining({ form_title: "Plan a journey", form_topic_general: "Trip advice", form_phone_help: "Choose a dial code", phone_label: "Call today", phone_hint: "Call us" }),
    expected_version: 3,
  }));
});

it("preloads the public hero and contact headings when no block was saved", async () => {
  get.mockResolvedValue({ data: { data: { data: {}, version: 0 } } });
  render(<ContactPageEditor />);
  expect(await screen.findByLabelText("Message button text")).toHaveValue("Send a Message");
  fireEvent.click(screen.getByText("Channels & Form"));
  expect(await screen.findByLabelText("Phone heading")).toHaveValue("International Booking Hotline");
  expect(screen.getByLabelText("Email heading")).toHaveValue("Email Support");
  expect(screen.getByLabelText("Hours heading")).toHaveValue("Live Operations Response");
});

it("displays CMS heading, name hint and submit action on the general contact form", async () => {
  render(<ContactPage />);
  await screen.findByText("Plan a journey");
  expect(screen.getByPlaceholderText("Enter traveller name")).toBeInTheDocument();
  expect(screen.getByText("Choose a dial code")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Trip advice" })).toHaveValue("General Inquiry");
  expect(screen.getByRole("option", { name: "Manage a trip" })).toHaveValue("Booking Assistance");
  expect(screen.getByRole("option", { name: "Feedback / Help Desk" })).toHaveValue("Feedback or Complaint");
  expect(screen.getByRole("button", { name: /Send my inquiry/ })).toHaveAttribute("type", "submit");
});
