import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CustomerPaymentsPage from "@/app/customer/payments/page";
import CustomerPaymentResultPage from "@/app/customer/payments/[result]/page";
import { BOOKING_PAYMENT_AUTHORIZED_MESSAGE } from "@/lib/constants/bookingStatus";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const searchParams = new URLSearchParams({ booking_id: "6", provider: "stripe", session_id: "fixture" });
vi.mock("@/lib/api/client", () => ({ default: api }));
vi.mock("next/navigation", () => ({ useParams: () => ({ result: "success" }), useSearchParams: () => searchParams }));
vi.mock("@/hooks/useCurrency", async () => {
  const { formatCurrency } = await import("@/lib/utils/currency");
  return { useCurrency: () => ({ formatRecord: formatCurrency }) };
});

describe("Customer payments", () => {
  it("uses the recorded authorization in its own currency and preserves other amount displays", async () => {
    const cases = [
      { payment_status: "authorized", authorized_amount: "215.50", paid_amount: "0.00", expected: "NZ$215.50" },
      { payment_status: "authorized", authorized_amount: null, paid_amount: "0.00", expected: "Unavailable" },
      { payment_status: "authorized", authorized_amount: "0.00", paid_amount: "0.00", expected: "Unavailable" },
      { payment_status: "captured", authorized_amount: "250.00", paid_amount: "250.00", expected: "NZ$250.00" },
      { payment_status: "paid", authorized_amount: "250.00", paid_amount: "250.00", expected: "NZ$250.00" },
      { payment_status: "partially_paid", authorized_amount: "250.00", paid_amount: "60.00", expected: "NZ$60.00" },
      { payment_status: "refunded", paid_amount: "52.00", refunded_amount: "52.00", expected: "NZ$52.00" },
      { payment_status: "failed", paid_amount: "0.00", expected: "NZ$0.00" },
      { payment_status: "cancelled", paid_amount: "0.00", expected: "NZ$0.00" },
    ];
    const items = cases.map(({ payment_status, authorized_amount, paid_amount, refunded_amount }, index) => ({
      payment_status, authorized_amount, paid_amount, refunded_amount,
      booking_id: index + 1, booking_code: `PAY-FIXTURE-${index}`, payment_method: "card", currency: "NZD", total_amount: "250.00",
    }));
    api.get.mockResolvedValue({ data: { total: items.length, items } });

    render(<CustomerPaymentsPage />);
    const table = await screen.findByRole("table", { name: "Customer payments" });
    for (const [index, payment] of cases.entries()) {
      const row = within(table).getByRole("row", { name: new RegExp(`PAY-FIXTURE-${index}`) });
      expect(within(row).getByText(payment.payment_status.replaceAll("_", " "))).toBeInTheDocument();
      expect(within(row).getByText(payment.expected)).toBeInTheDocument();
    }
  });

  it("keeps the payment result and receipt while removing duplicate copy from the notice", async () => {
    api.post.mockResolvedValue({ data: { data: { payment_code: "PAY-FIXTURE", gateway_reference: "fixture-reference" } } });
    render(<CustomerPaymentResultPage />);

    expect(await screen.findByRole("heading", { name: "Payment authorized" })).toBeInTheDocument();
    const notice = screen.getByText("Booking Request Received");
    expect(notice.parentElement).not.toHaveTextContent(BOOKING_PAYMENT_AUTHORIZED_MESSAGE);
    expect(screen.getAllByText(BOOKING_PAYMENT_AUTHORIZED_MESSAGE)).toHaveLength(1);
    expect(screen.getByText("Payment receipt")).toBeInTheDocument();
    expect(screen.getByText("PAY-FIXTURE")).toBeInTheDocument();
    expect(screen.getByText("fixture-reference")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View booking" })).toHaveAttribute("href", "/customer/bookings/6");
    expect(screen.getByRole("link", { name: "Payment history" })).toHaveAttribute("href", "/customer/payments");
    expect(api.post).toHaveBeenCalledWith("/payments/stripe/confirm-return", { booking_id: 6, session_id: "fixture" });
  });
});
