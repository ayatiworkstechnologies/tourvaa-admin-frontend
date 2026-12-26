import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCurrency } from "@/hooks/useCurrency";
import { bookingCurrencyFormatter } from "@/lib/utils/bookingCurrency";

vi.mock("@/lib/api/client", () => ({ default: {
  get: async (path: string) => ({ data: { data: path === "/currency/rates"
    ? { rates: { " nzd ": "2", USD: 1, EUR: 0.8, CAD: -1 } }
    : { country_code: "US", currency: "USD" } } }),
} }));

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
