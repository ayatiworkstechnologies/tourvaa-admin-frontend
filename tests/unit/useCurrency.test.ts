import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import api from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";

vi.mock("@/lib/api/client", () => ({
  default: { get: vi.fn(() => new Promise(() => undefined)) },
}));

describe("country-driven currency selection", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it("keeps the country's currency when rates are still loading", async () => {
    const { setDisplayCountry } = await import("@/hooks/useCurrency");

    await setDisplayCountry("NZ", "NZD");

    expect(localStorage.getItem("tourvaa_display_country")).toBe("NZ");
    expect(localStorage.getItem("tourvaa_display_currency")).toBe("NZD");
  });

  it("converts the original booking and settlement amounts after each display currency change", async () => {
    const rates = { USD: 1, NZD: 1.75, INR: 85, AUD: 1.5, GBP: 0.8, EUR: 0.9, CAD: 1.4, JPY: 150 };
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: { data: url === "/currency/rates" ? { rates, base: "USD" } : {} },
    }));
    const { useCurrency } = await import("@/hooks/useCurrency");
    const { result } = renderHook(() => useCurrency());
    await waitFor(() => expect(result.current.loading).toBe(false));

    for (const code of ["NZD", "USD", "INR", "AUD", "GBP", "EUR", "CAD", "JPY", "USD", "NZD"] as const) {
      act(() => result.current.setCode(code));
      expect(result.current.code).toBe(code);
      for (const amount of [2093.04, 0, 1846.8, 102.6, 143.64]) {
        expect(result.current.format(amount, "NZD")).toBe(formatCurrency(amount / rates.NZD * rates[code], code));
      }
      expect(result.current.format(100, "USD")).toBe(formatCurrency(100 * rates[code], code));
      expect(result.current.format(100, "XTS")).toBe(formatCurrency(100, "XTS"));
    }
    expect(result.current.format(2093.04, "NZD")).toBe(formatCurrency(2093.04, "NZD"));
  });
});
