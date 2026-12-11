import { describe, expect, it } from "vitest";
import { calculateAdminPricingPreview, isPricingPreviewDiscountEligible } from "@/lib/tours/adminPricingPreview";

const slabs = [
  { adult: 1140, child: 1040, adultExpected: 1046.52, childExpected: 954.72 },
  { adult: 970, child: 900, adultExpected: 890.46, childExpected: 826.2 },
  { adult: 700, child: 600, adultExpected: 642.6, childExpected: 550.8 },
  { adult: 550, child: 500, adultExpected: 504.9, childExpected: 459 },
];

describe("Admin pricing preview", () => {
  it("applies supplier offer, markup, then Tourvaa offer for every adult and child slab", () => {
    for (const slab of slabs) {
      const adult = calculateAdminPricingPreview(slab.adult, 10, 10, 70, 40);
      const child = calculateAdminPricingPreview(slab.child, 10, 10, 70, 40);

      expect(adult.customerPrice).toBe(slab.adultExpected);
      expect(child.customerPrice).toBe(slab.childExpected);
      expect(adult.netProfit).toBeCloseTo(adult.customerPrice - adult.supplierPayout, 2);
      expect(child.netProfit).toBeCloseTo(child.customerPrice - child.supplierPayout, 2);
    }
  });

  it("preserves all four scenarios across every adult and child slab", () => {
    const expected = [
      { noDiscount: [1938, 1768], supplierOnly: [1744.2, 1591.2], both: [1046.52, 954.72], tourvaaOnly: [1162.8, 1060.8] },
      { noDiscount: [1649, 1530], supplierOnly: [1484.1, 1377], both: [890.46, 826.2], tourvaaOnly: [989.4, 918] },
      { noDiscount: [1190, 1020], supplierOnly: [1071, 918], both: [642.6, 550.8], tourvaaOnly: [714, 612] },
      { noDiscount: [935, 850], supplierOnly: [841.5, 765], both: [504.9, 459], tourvaaOnly: [561, 510] },
    ];
    const scenarios = [
      { supplierDiscount: 0, tourvaaDiscount: 0, key: "noDiscount" },
      { supplierDiscount: 10, tourvaaDiscount: 0, key: "supplierOnly" },
      { supplierDiscount: 10, tourvaaDiscount: 40, key: "both" },
      { supplierDiscount: 0, tourvaaDiscount: 40, key: "tourvaaOnly" },
    ] as const;

    slabs.forEach((slab, index) => {
      for (const scenario of scenarios) {
        const prices = [slab.adult, slab.child].map((base) => calculateAdminPricingPreview(
          base, scenario.supplierDiscount, 10, 70, scenario.tourvaaDiscount,
        ).customerPrice);
        expect(prices).toEqual(expected[index][scenario.key]);
      }
    });
  });

  it("keeps supplier commission outside customer pricing", () => {
    const tenPercentCommission = calculateAdminPricingPreview(900, 10, 10, 70, 40);
    const noCommission = calculateAdminPricingPreview(900, 10, 0, 70, 40);

    expect(tenPercentCommission.customerPrice).toBe(noCommission.customerPrice);
    expect(tenPercentCommission.supplierPayout).toBe(729);
    expect(tenPercentCommission.netProfit).toBe(97.2);
  });

  it("excludes scheduled, expired, inactive, and exhausted offers from the Admin preview", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    const base = {
      discount_name: "Offer", discount_type: "percentage" as const, discount_value: 10,
      discount_scope: "tour", minimum_booking_amount: 0, status: "active",
    };

    expect(isPricingPreviewDiscountEligible({ ...base, start_date: "2026-12-08T00:00:00Z", end_date: "2027-05-31T23:59:59Z" }, now)).toBe(true);
    expect(isPricingPreviewDiscountEligible({ ...base, start_date: "2026-12-12T00:00:00Z" }, now)).toBe(false);
    expect(isPricingPreviewDiscountEligible({ ...base, end_date: "2026-12-09T23:59:59Z" }, now)).toBe(false);
    expect(isPricingPreviewDiscountEligible({ ...base, status: "inactive" }, now)).toBe(false);
    expect(isPricingPreviewDiscountEligible({ ...base, usage_limit: 3, used_count: 3 }, now)).toBe(false);
  });
});
