import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import CurrencySelector from "@/components/public/CurrencySelector";
import LanguageCurrencySelector from "@/components/public/LanguageCurrencySelector";
import { bookingCurrencyFormatter } from "@/lib/utils/bookingCurrency";

const { fetchPublicCountries } = vi.hoisted(() => ({ fetchPublicCountries: vi.fn() }));
vi.mock("@/lib/api/publicClient", () => ({ fetchPublicCountries }));
vi.mock("@/hooks/useCurrency", () => ({
  PUBLIC_HEADER_COUNTRY_CODES: [],
  useCurrency: () => ({
    code: "EUR", symbol: "€", currencies: [
      { code: "USD", symbol: "$" },
      { code: "NZD", symbol: "NZ$" }, { code: "SGD", symbol: "S$" },
    ],
  }),
}));

it.each([CurrencySelector, LanguageCurrencySelector])("uses only explicitly enabled menu currencies", async (Selector) => {
  fetchPublicCountries.mockResolvedValue([{ country_code: "NZ", currency_code: "NZD", country_name: "New Zealand" }]);
  render(<Selector />);
  const toggle = screen.getByRole("button");
  fireEvent.click(toggle);
  await screen.findByText("NZD");
  expect(fetchPublicCountries).toHaveBeenCalledWith(false, true);
  expect(screen.queryByText(/SGD/)).toBeNull();
  expect(screen.queryByText(/USD/)).toBeNull();
  fireEvent.click(toggle);
  fetchPublicCountries.mockResolvedValue([{ country_code: "SG", currency_code: "SGD", country_name: "Singapore" }]);
  fireEvent.click(toggle);
  await screen.findByText("SGD");
  expect(screen.queryByText("NZD")).toBeNull();
});

it("prefers the saved exchange rate in either direction and falls back for third currencies", () => {
  const snapshot = { supplier_currency: "NZD", display_currency: "USD", exchange_rate: "0.5" };
  const format = vi.fn(() => "live rate");
  const formatExact = (amount: unknown, code?: string) => code + " " + amount;
  const display = { code: "USD", format, formatExact };
  expect(bookingCurrencyFormatter(snapshot, display)("160", "NZD")).toBe("USD 80");
  expect(bookingCurrencyFormatter(snapshot, { ...display, code: "NZD" })("80", "USD")).toBe("NZD 160");
  expect(format).not.toHaveBeenCalled();
  expect(bookingCurrencyFormatter(snapshot, display)("160", "EUR")).toBe("live rate");
});
