import type { TourDiscount } from "@/lib/api/services/tourDetailService";

/** Customer and supplier amounts shown in the Admin tour pricing preview. */
const money = (value: number) => Math.round(value * 100) / 100;

export function isPricingPreviewDiscountEligible(item: TourDiscount, now = new Date()) {
  if (item.status !== "active") return false;
  if (item.start_date && new Date(item.start_date) > now) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (item.end_date && new Date(item.end_date) < today) return false;
  if (item.usage_limit != null && Number(item.used_count ?? 0) >= Number(item.usage_limit)) return false;
  return true;
}

function withMarkup(price: number | null | undefined, markupPercent: number | null | undefined) {
  return Math.round(Number(price ?? 0) * (1 + Number(markupPercent ?? 0) / 100) * 100) / 100;
}

export function calculateAdminPricingPreview(
  supplierListPrice: number,
  supplierDiscountPercent: number,
  supplierCommissionPercent: number,
  markupPercent: number,
  tourvaaDiscountPercent: number,
) {
  const supplierPriceToTourvaa = money(supplierListPrice * (1 - supplierDiscountPercent / 100));
  const supplierPayout = money(supplierPriceToTourvaa * (1 - supplierCommissionPercent / 100));
  const storefrontPriceBeforeDiscount = withMarkup(supplierPriceToTourvaa, markupPercent);
  const storefrontPriceWithoutSupplierOffer = withMarkup(supplierListPrice, markupPercent);
  const customerPrice = money(storefrontPriceBeforeDiscount * (1 - tourvaaDiscountPercent / 100));
  const comparisonPrice = tourvaaDiscountPercent > 0 ? storefrontPriceBeforeDiscount : storefrontPriceWithoutSupplierOffer;
  const markupAmount = money(storefrontPriceWithoutSupplierOffer - supplierListPrice);
  const commissionAmount = money(supplierPriceToTourvaa - supplierPayout);
  const tourvaaDiscountAmount = money(storefrontPriceBeforeDiscount - customerPrice);
  const netProfit = money(customerPrice - supplierPayout);

  return {
    supplierPriceToTourvaa,
    supplierPayout,
    storefrontPrice: comparisonPrice,
    customerPrice,
    markupAmount,
    commissionAmount,
    tourvaaDiscountAmount,
    grossProfit: netProfit,
    netProfit,
  };
}
