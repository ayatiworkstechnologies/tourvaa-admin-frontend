import { Suspense } from "react";
import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AgentBookingDetailPage from "@/app/agent/bookings/[id]/page";

const { get, router, searchParams } = vi.hoisted(() => ({
  get: vi.fn(), router: { replace: vi.fn() }, searchParams: new URLSearchParams(),
}));
vi.mock("@/lib/api/client", () => ({ default: { get } }));
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => searchParams }));
vi.mock("@/components/bookings/BookingPaymentModal", () => ({ default: () => null }));
vi.mock("@/components/messaging/BookingMessageThread", () => ({ default: () => null }));
vi.mock("@/hooks/useCurrency", () => {
  const format = (amount: number | string, currency: string) =>
    new Intl.NumberFormat("en-NZ", { style: "currency", currency, currencyDisplay: "code" }).format(Number(amount));
  return { useCurrency: () => ({ format, formatExact: format, code: "INR", convert: Number, outputCode: (source: string) => source }) };
});

const summary = {
  transaction_type: "Booking Reserved",
  is_reserved: true,
  currency: "NZD",
  commission_currency: "NZD",
  total_booking_amount: "2093.04",
  commission_percentage: "5.00",
  commission_amount: "102.60",
  commission_payable: "102.60",
  agent_price_after_commission: "1990.44",
  amount_paid: "0.00",
  invoice_status: "pending",
  commission_status: "pending",
  payment_due_date: null,
};

async function showBooking(overrides: Record<string, unknown> = {}) {
  get.mockImplementation(async (url: string) => url === "/bookings/36"
    ? { data: { data: {
      id: 36, booking_code: "TVAA-36", booking_status: "confirmed", payment_status: "pending",
      agent_payment_method: "pay_later", balance_due_date: "2027-03-05", agent_payment_summary: summary,
      ...overrides,
    } } }
    : { data: { items: [] } });
  const params = Promise.resolve({ id: "36" });
  await act(async () => {
    render(<Suspense fallback={null}><AgentBookingDetailPage params={params} /></Suspense>);
  });
  await screen.findByRole("heading", { name: "Booking Information" });
}

function row(label: string) {
  return within(screen.getByText(label).parentElement!);
}

describe("Agent booking details", () => {
  it("shows the original storefront calculation separately from reversed earnings", async () => {
    await showBooking({ booking_status: "cancelled", agent_payment_summary: {
      ...summary, currency: "INR", commission_currency: "INR", commission_reversed: true,
      total_booking_amount: "105688.48", commission_percentage: "10.00", commission_base_amount: "0.00",
      commission_amount: "0.00", commission_payable: "0.00", agent_price_after_commission: "105688.48",
    } });
    expect(screen.queryByText(/Commission reversed|No commission is payable|original storefront calculation/i)).toBeNull();
    expect(row("Agent Commission Amount").getByText(/10,568\.85/)).toBeInTheDocument();
    expect(row("Agent Price After Commission").getByText(/95,119\.63/)).toBeInTheDocument();
    expect(row("Commission Payable to Agent").getByText(/0\.00/)).toBeInTheDocument();
  });

  it("shows the full approved ID rate on the Reserve Now storefront total", async () => {
    await showBooking({ agent_payment_summary: {
      ...summary, commission_estimate: true, commission_base_amount: "1139.13",
      commission_amount: "113.91", commission_percentage: "10.00", total_booking_amount: "1139.13",
      agent_price_after_commission: "1025.22", commission_payable: "0.00",
    } });
    expect(screen.queryByText(/Commission cap applied/)).toBeNull();
    expect(row("Approved Agent Commission").getByText("10.00%")).toBeInTheDocument();
    expect(row("Estimated Agent Commission").getByText(/113\.91/)).toBeInTheDocument();
    expect(row("Agent Price After Commission").getByText(/1,025\.22/)).toBeInTheDocument();
  });

  it("explains historical capped amounts returned by older records", async () => {
    await showBooking({ agent_payment_summary: {
      ...summary, commission_estimate: true, commission_before_cap: "113.91", commission_cap_reduction: "2.23", commission_base_amount: "1139.13", effective_commission_percentage: "9.80", commission_amount: "111.68",
      commission_percentage: "10.00", total_booking_amount: "1139.13", agent_price_after_commission: "1027.45",
      commission_payable: "0.00",
    } });
    expect(screen.getByText(/Commission cap applied/)).toHaveTextContent("113.91");
    expect(screen.getByText(/Commission cap applied/)).toHaveTextContent("2.23");
    expect(screen.getByText(/Commission cap applied/)).toHaveTextContent("9.80%");
    expect(row("Estimated eligible amount").getByText(/1,139\.13/)).toBeInTheDocument();
    expect(row("Approved Agent Commission").getByText("10.00%")).toBeInTheDocument();
    expect(row("Estimated Agent Commission").getByText(/111\.68/)).toBeInTheDocument();
    expect(row("Agent Price After Commission").getByText(/1,027\.45/)).toBeInTheDocument();
  });

  it("shows the confirmed booking's approved commission values and scheduled due date", async () => {
    await showBooking({
      status_history: [
        { id: 1, new_status: "pending_supplier_acceptance", reason: "Booking created", created_at: "2026-12-16" },
        { id: 2, new_status: "supplier_accepted", reason: "Supplier accepted booking", created_at: "2026-12-17" },
        { id: 3, new_status: "confirmed", reason: "Automatically confirmed", created_at: "2026-12-18" },
      ],
    });
    expect(row("Payment Due Date").getByText("5 Mar 2027")).toBeInTheDocument();
    expect(row("Agent Commission Amount").getByText(/102\.60/)).toBeInTheDocument();
    expect(row("Agent Price After Commission").getByText(/1,990\.44/)).toBeInTheDocument();
    const timeline = screen.getByRole("heading", { name: "Status Timeline" }).parentElement!;
    expect(timeline.textContent?.trim()).toBe("Status TimelineAccepted18 Dec 2026Booking ConfirmedPending16 Dec 2026Booking Request Received");
  });

  it("keeps completion and non-adjacent acceptance events in the timeline", async () => {
    await showBooking({
      booking_status: "completed",
      status_history: [
        { id: 1, new_status: "supplier_accepted", created_at: "2026-12-15" },
        { id: 2, new_status: "pending_supplier_acceptance", created_at: "2026-12-16" },
        { id: 3, new_status: "supplier_accepted", created_at: "2026-12-17" },
        { id: 4, new_status: "confirmed", created_at: "2026-12-18" },
        { id: 5, new_status: "completed", created_at: "2026-12-19" },
      ],
    });
    const timeline = screen.getByRole("heading", { name: "Status Timeline" }).parentElement!;
    expect(timeline.textContent?.trim()).toBe(
      "Status TimelineConfirmed19 Dec 2026Booking CompletedAccepted18 Dec 2026Booking ConfirmedPending16 Dec 2026Booking Request ReceivedAccepted15 Dec 2026Booking Confirmed",
    );
  });

  it("preserves an explicit due date from the existing payment summary", async () => {
    await showBooking({ agent_payment_summary: { ...summary, payment_due_date: "2027-03-02" } });
    expect(row("Payment Due Date").getByText("2 Mar 2027")).toBeInTheDocument();
  });

  it("shows the TVAA-3 checkout deadline when the summary and booking dates are empty", async () => {
    await showBooking({ payment_due_date: null, balance_due_date: "2026-12-11", amount_pending: "1259.67",
      agent_payment_summary: { ...summary, payment_due_date: "" } });
    expect(row("Payment Due Date").getByText("11 Dec 2026")).toBeInTheDocument();
  });

  it("uses the saved booking deadline before the calculated schedule without shifting the day", async () => {
    await showBooking({ payment_due_date: "2026-12-11T00:00:00+13:00" });
    expect(row("Payment Due Date").getByText("11 Dec 2026")).toBeInTheDocument();
  });

  it("does not show a stale deadline after the balance is settled", async () => {
    await showBooking({ amount_pending: "0.00" });
    expect(row("Payment Due Date").getByText("-")).toBeInTheDocument();
  });

  it("leaves the due date blank when the backend has no saved date or schedule", async () => {
    await showBooking({ balance_due_date: null });
    expect(row("Payment Due Date").getByText("-")).toBeInTheDocument();
  });

  it("leaves the due date out of a paid-in-full booking", async () => {
    await showBooking({
      agent_payment_method: "pay_full",
      payment_status: "paid",
      agent_payment_summary: { ...summary, is_reserved: false, transaction_type: "Full Payment" },
    });
    expect(screen.queryByText("Payment Due Date")).toBeNull();
    expect(screen.getByText("Commission Payable to Agent")).toBeInTheDocument();
  });

  it.each([
    ["pending_supplier_acceptance", "Pending", "Booking Request Received"],
    ["supplier_accepted", "Accepted", "Booking Confirmed"],
    ["confirmed", "Accepted", "Booking Confirmed"],
    ["completed", "Confirmed", "Booking Completed"],
    ["cancelled", "Cancelled", "Booking Cancelled"],
    ["declined", "Cancelled by Tourvaa", undefined],
  ])("displays %s as %s consistently", async (booking_status, label, description) => {
    await showBooking({
      booking_status,
      status_history: [{
        id: 1, new_status: booking_status, change_source: "supplier",
        reason: "Supplier accepted booking", created_at: "2026-12-16",
      }],
    });
    const info = row("Booking Status");
    const timeline = within(screen.getByRole("heading", { name: "Status Timeline" }).parentElement!);
    expect(info.getByText(label)).toBeInTheDocument();
    expect(timeline.getByText(label)).toBeInTheDocument();
    expect(timeline.getByText("16 Dec 2026")).toBeInTheDocument();
    expect(timeline.queryByText(/supplier/i)).toBeNull();
    if (description) {
      expect(info.getByText(description)).toBeInTheDocument();
      expect(timeline.getByText(description)).toBeInTheDocument();
    }
    if (booking_status !== "completed") expect(screen.queryByText("Booking Completed")).toBeNull();
  });
});
