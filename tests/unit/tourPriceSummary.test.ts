import { describe, expect, it } from "vitest";
import { getTourPriceSummary } from "@/lib/tours/tourPriceSummary";

describe("Tour Details customer price summary", () => {
  it("compares final price with the post-supplier, pre-promotion amount", () => {
    const summary = getTourPriceSummary({
      finalAmount: 2093.04,
      taxAmount: 0,
      feeAmount: 0,
      groupDiscountAmount: 0,
      promotionDiscountAmount: 1395.36,
    });

    expect(summary.comparisonTotal).toBe(3488.4);
    expect(summary.customerPriceAfterDiscounts).toBe(2093.04);
    expect(summary.savings).toBe(1395.36);
  });

  it("does not add supplier-funded savings to customer-facing savings", () => {
    const summary = getTourPriceSummary({
      finalAmount: 2093.04,
      taxAmount: 0,
      feeAmount: 0,
      groupDiscountAmount: 0,
      promotionDiscountAmount: 1395.36,
    });

    expect(summary.comparisonTotal).not.toBe(3876);
    expect(summary.savings).not.toBe(1782.96);
  });

  it("keeps tax and fees outside promotional savings", () => {
    const summary = getTourPriceSummary({
      finalAmount: 2200,
      taxAmount: 100,
      feeAmount: 10,
      groupDiscountAmount: 0,
      promotionDiscountAmount: 1395.36,
    });

    expect(summary.customerPriceAfterDiscounts).toBe(2090);
    expect(summary.comparisonTotal).toBe(3485.36);
    expect(summary.savings).toBe(1395.36);
  });
});
