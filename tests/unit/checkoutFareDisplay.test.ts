import { describe, expect, it } from "vitest";
import { getCheckoutFareDisplay } from "@/lib/tours/checkoutFareDisplay";

describe("checkout fare display", () => {
  it.each([
    ["no offers", "3876", "0", "0", 3876, 0, 3876],
    ["supplier only", "3488.40", "387.60", "0", 3876, 387.6, 3488.4],
    ["Tourvaa only", "3876", "0", "1550.40", 3876, 0, 2325.6],
    ["both offers", "3488.40", "387.60", "1395.36", 3488.4, 0, 2093.04],
    ["mixed adult and child fares", "2854.30", "317.14", "1141.72", 2854.3, 0, 1712.58],
  ] as const)("%s reconciles the visible fare and automatic offers", (_, base, supplier, automatic, displayedBase, displayedSupplier, payable) => {
    const display = getCheckoutFareDisplay({
      base_amount: base,
      supplier_offer_discount_amount: supplier,
      automatic_discount_amount: automatic,
      discount_amount: automatic,
    }, false, 40);

    expect(display.baseFare).toBeCloseTo(displayedBase, 2);
    expect(display.supplierDiscount).toBe(displayedSupplier);
    expect(display.baseFare - display.supplierDiscount - display.automaticDiscount).toBeCloseTo(payable, 2);
    if (Number(automatic) > 0) expect(display.automaticLabel).toBe("Automatic Tourvaa Offer (40%)");
  });

  it("keeps the same automatic fare lines when a manual promo is applied or removed", () => {
    const quote = {
      base_amount: "3488.40", supplier_offer_discount_amount: "387.60",
      automatic_discount_amount: "1395.36", group_discount_amount: "0",
      discount_amount: "1495.36", manual_promo_discount_amount: "100.00",
    };
    const display = getCheckoutFareDisplay(quote, true, 40);
    expect(display).toEqual(getCheckoutFareDisplay({ ...quote, discount_amount: "1395.36" }, false, 40));
    expect(display.baseFare - display.automaticDiscount - Number(quote.manual_promo_discount_amount)).toBeCloseTo(1993.04, 2);
  });

  it.each([
    ["1–2", "1744.20", "193.80", "697.68", 1046.52],
    ["3–5", "1484.10", "164.90", "593.64", 890.46],
    ["6–10", "1071.00", "119.00", "428.40", 642.60],
    ["11–15", "841.50", "93.50", "336.60", 504.90],
  ] as const)("uses the quoted amounts for the %s slab", (_, base, supplier, automatic, final) => {
    const display = getCheckoutFareDisplay({
      base_amount: base, supplier_offer_discount_amount: supplier,
      automatic_discount_amount: automatic, discount_amount: automatic,
    }, false, 40);
    expect(display.supplierDiscount).toBe(0);
    expect(display.baseFare - display.automaticDiscount).toBeCloseTo(final, 2);
  });

  it("keeps a legacy manual-only amount out of the automatic row", () => {
    const display = getCheckoutFareDisplay({
      base_amount: "3488.40", supplier_offer_discount_amount: "387.60", discount_amount: "100",
    }, true, 40);
    expect(display.automaticDiscount).toBe(0);
    expect(display.supplierDiscount).toBe(387.6);
  });

  it("uses the quoted group reduction and avoids a percentage that does not match the quote", () => {
    const display = getCheckoutFareDisplay({
      base_amount: "1000", group_discount_amount: "100", automatic_discount_amount: "200", discount_amount: "200",
    }, false, 40);
    expect(display.groupDiscount).toBe(100);
    expect(display.automaticLabel).toBe("Automatic Tourvaa Offer");
    expect(display.baseFare - display.groupDiscount - display.automaticDiscount).toBe(700);
  });
});
