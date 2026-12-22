type FareQuote = {
  base_amount: string;
  supplier_offer_discount_amount?: string;
  group_discount_amount?: string;
  automatic_discount_amount?: string;
  discount_amount: string;
};

export function getCheckoutFareDisplay(
  quote: FareQuote,
  promoApplied: boolean,
  advertisedTourvaaPercent?: number | null,
) {
  const base = Number(quote.base_amount);
  const supplierDiscount = Number(quote.supplier_offer_discount_amount ?? 0);
  const groupDiscount = Number(quote.group_discount_amount ?? 0);
  const automaticDiscount = Number(quote.automatic_discount_amount ?? (promoApplied ? 0 : quote.discount_amount));
  const visibleSupplierDiscount = automaticDiscount > 0 ? 0 : supplierDiscount;
  const percent = Number(advertisedTourvaaPercent ?? 0);
  // The quote supplies the amount, but not the percentage. Use the tour's
  // percentage only when it matches the quoted reduction to the cent.
  const showPercent = automaticDiscount > 0 && percent > 0
    && Math.round((base - groupDiscount) * percent) === Math.round(automaticDiscount * 100);

  return {
    baseFare: base + visibleSupplierDiscount,
    supplierDiscount: visibleSupplierDiscount,
    groupDiscount,
    automaticDiscount,
    automaticLabel: showPercent ? `Automatic Tourvaa Offer (${percent}%)` : "Automatic Tourvaa Offer",
  };
}
