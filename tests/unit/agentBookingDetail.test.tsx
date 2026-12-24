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
  return { useCurrency: () => ({ format, formatExact: format }) };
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
