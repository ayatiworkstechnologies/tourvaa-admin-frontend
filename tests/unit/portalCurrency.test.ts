import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCurrency } from "@/hooks/useCurrency";
import { agentCommissionQuote, bookingCurrencyFormatter, supplierPayableDisplay } from "@/lib/utils/bookingCurrency";

vi.mock("@/lib/api/client", () => ({ default: {
  get: async (path: string) => ({ data: { data: path === "/currency/rates"
    ? { rates: { " nzd ": "2", USD: 1, EUR: 0.8, CAD: -1 } }
    : { country_code: "US", currency: "USD" } } }),
} }));

it("matches both Admin totals with the Supplier settlement at booking 3's locked rate", async () => {
  const { result } = renderHook(useCurrency);
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.setCode("USD"));
  const pricing_snapshot = { supplier_currency: "NZD", display_currency: "USD", exchange_rate: "0.541653" };
  const ledger = { currency: "NZD", net_payable: "2052.00" };
  const admin = { pricing_snapshot, supplier_breakdown: ledger, supplier_net_payable: "1999.00" };
  const supplier = { pricing_snapshot, supplier_payment_summary: ledger };
  const money = bookingCurrencyFormatter(pricing_snapshot, result.current);
  expect(money("2280.00", "NZD")).toBe("US$1,234.97");
  expect(money("228.00", "NZD")).toBe("US$123.50");
  for (const booking of [admin, supplier]) {
    expect(supplierPayableDisplay(booking, result.current)).toEqual({
      formatted: "US$1,111.47", recorded: "NZ$2,052.00",
    });
  }
  expect(supplierPayableDisplay({ pricing_snapshot }, result.current).formatted).toBe("-");
  act(() => result.current.setCode("NZD"));
  for (const booking of [admin, supplier]) {
    expect(supplierPayableDisplay(booking, result.current).formatted).toBe("NZ$2,052.00");
  }
  act(() => result.current.setCode("USD"));
});

it("converts booking breakdowns, ledger rows and mixed balances when the header changes", async () => {
  const { result } = renderHook(useCurrency);
  await waitFor(() => expect(result.current.loading).toBe(false));
  const snapshot = { supplier_currency: "NZD", display_currency: "USD", exchange_rate: "0.55" };
  const booking = () => bookingCurrencyFormatter(snapshot, result.current);
  const balances = [{ amount: "228", currency: "NZD" }, { amount: "12", currency: "USD" }];
  expect(booking()(2280, "NZD")).toBe("US$1,254.00");
  expect(booking()(2052, "NZD")).toBe("US$1,128.60");
  expect(booking()(228, "NZD")).toBe("US$125.40");
  expect(booking()(1254, "USD")).toBe("US$1,254.00");
  expect(result.current.formatRecord(228, "NZD")).toBe("US$114.00 (recorded NZ$228.00)");
  expect(result.current.formatTotal(balances)).toBe("US$126.00");
  act(() => result.current.setCode("NZD"));
  expect(booking()(1254, "USD")).toBe("NZ$2,280.00");
  expect(result.current.formatRecord(228, "NZD")).toBe("NZ$228.00");
  expect(result.current.formatTotal(balances)).toBe("NZ$252.00");
  act(() => result.current.setCode("EUR"));
  expect(booking()(2280, "NZD")).toBe(booking()(1254, "USD"));
  expect(result.current.formatTotal([{ amount: "99", currency: "CAD" }])).toBe("Conversion unavailable");
  expect(result.current.formatRecord(99, "CAD")).toBe("C$99.00");
});

it("uses the rounded checkout commission and the locked settlement without a round trip", async () => {
  const { result } = renderHook(useCurrency);
  await waitFor(() => expect(result.current.loading).toBe(false));
  const snapshot = { supplier_currency: "NZD", display_currency: "USD", exchange_rate: "50" };
  const summary = {
    transaction_type: "Full Payment", is_reserved: false, currency: "USD", commission_currency: "NZD",
    amount_paid: "100.05", total_booking_amount: "100.05", commission_base_amount: "2.00",
    commission_percentage: "10", commission_amount: "0.20", checkout_commission: "10.01",
    commission_payable: "0.20", commission_status: "pending", invoice_status: "paid",
    agent_price_after_commission: "90.04",
  } as const;
  act(() => result.current.setCode("USD"));
  expect(agentCommissionQuote(summary, snapshot, result.current)).toEqual({
    commission: "US$10.01", afterCommission: "US$90.04", payable: "US$10.01",
  });
  act(() => result.current.setCode("NZD"));
  expect(agentCommissionQuote(summary, snapshot, result.current)).toEqual({
    commission: "NZ$0.20", afterCommission: "NZ$1.80", payable: "NZ$0.20",
  });
  expect(agentCommissionQuote({ ...summary, commission_estimate: true, commission_payable: "0.00" },
    snapshot, result.current)?.payable).toBeNull();
  act(() => result.current.setCode("USD"));
});
