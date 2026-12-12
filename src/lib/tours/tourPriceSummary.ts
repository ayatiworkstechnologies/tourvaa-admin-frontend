/** Customer-facing comparison after supplier settlement pricing. */
const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function getTourPriceSummary(input: {
  finalAmount: number;
  taxAmount: number;
  feeAmount: number;
  groupDiscountAmount: number;
  promotionDiscountAmount: number;
}) {
  const customerPriceAfterDiscounts = money(Math.max(
    0,
    input.finalAmount - input.taxAmount - input.feeAmount,
  ));
  const customerFacingDiscount = Math.max(0, input.groupDiscountAmount)
    + Math.max(0, input.promotionDiscountAmount);
  const comparisonTotal = money(customerPriceAfterDiscounts + customerFacingDiscount);

  return {
    customerPriceAfterDiscounts,
    comparisonTotal,
    savings: money(Math.max(0, comparisonTotal - customerPriceAfterDiscounts)),
  };
}
