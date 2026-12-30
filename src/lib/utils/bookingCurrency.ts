import type { AgentPaymentSummary } from "@/lib/api/services/bookingService";
import type { useCurrency } from "@/hooks/useCurrency";

export type BookingCurrencySnapshot = {
  supplier_currency?: string | null;
  display_currency?: string | null;
  exchange_rate?: string | null;
};

// The locked rate is in payer units per supplier unit. Other pairs still
// use the normal display rates, as they do in the report service.
export function bookingCurrencyFormatter(
  snapshot: BookingCurrencySnapshot | undefined,
  display: Pick<ReturnType<typeof useCurrency>, "code" | "format" | "formatExact"> & Partial<Pick<ReturnType<typeof useCurrency>, "outputCode">>,
) {
  const supplier = snapshot?.supplier_currency?.trim().toUpperCase();
  const payer = snapshot?.display_currency?.trim().toUpperCase();
  const rate = Number(snapshot?.exchange_rate);
  return (value: string | number | null | undefined, source?: string | null) => {
    const from = source?.trim().toUpperCase() || payer || "USD";
    if (supplier && payer && supplier !== payer && Number.isFinite(rate) && rate > 0) {
      if (from === supplier && display.code !== supplier) {
        const paidCurrencyValue = Number(value ?? 0) * rate;
        if (display.code === payer) return display.formatExact(paidCurrencyValue, payer);
        // Use the same payer basis for every line in a third display currency.
        if (display.outputCode?.(payer) === display.code) return display.format(paidCurrencyValue, payer);
      }
      if (from === payer && display.code === supplier) return display.formatExact(Number(value ?? 0) / rate, supplier);
    }
    return display.format(value, from);
  };
}

type SupplierSettlement = { currency: string; net_payable: string };

// Keep the ledger value paired with its own currency. A legacy top-level
// snapshot may differ from the settlement and is in supplier units.
export function supplierPayableDisplay(booking: {
  pricing_snapshot?: BookingCurrencySnapshot;
  supplier_breakdown?: SupplierSettlement | null;
  supplier_payment_summary?: SupplierSettlement | null;
  supplier_net_payable?: string | null;
} | null | undefined, display: Parameters<typeof bookingCurrencyFormatter>[1]) {
  const settlement = booking?.supplier_breakdown ?? booking?.supplier_payment_summary;
  const amount = settlement ? settlement.net_payable : booking?.supplier_net_payable;
  const currency = settlement?.currency || booking?.pricing_snapshot?.supplier_currency;
  if (!currency?.trim() || amount == null || !String(amount).trim() || !Number.isFinite(Number(amount))) {
    return { formatted: "-", recorded: "-" };
  }
  return {
    formatted: bookingCurrencyFormatter(booking?.pricing_snapshot, display)(amount, currency),
    recorded: display.formatExact(amount, currency),
  };
}

// Use the rounded checkout amount where available. Converting a rounded
// settlement back to checkout can change the original quote by several cents.
export function agentCommissionQuote(
  summary: AgentPaymentSummary | null | undefined,
  snapshot: BookingCurrencySnapshot | undefined,
  display: Pick<ReturnType<typeof useCurrency>, "code" | "convert" | "outputCode" | "formatExact">,
) {
  // Fixed agreements have no percentage base, even when a ledger has an implied rate.
  if (!summary || summary.commission_base_amount == null) return null;
  if (!summary.commission_reversed && summary.checkout_commission == null) return null;
  const source = summary.currency.toUpperCase();
  const amount = Number(summary.total_booking_amount);
  const rate = Number(snapshot?.exchange_rate);
  const locked = source === snapshot?.display_currency?.toUpperCase() &&
    display.code === snapshot?.supplier_currency?.toUpperCase() && source !== display.code &&
    Number.isFinite(rate) && rate > 0;
  const currency = locked ? display.code : display.outputCode(source);
  const total = Math.round((locked ? amount / rate : display.convert(amount, source)) * 100);
  const basisPoints = Math.round(Number(summary.commission_percentage) * 100);
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000) return null;
  const commission = summary.commission_reversed
    ? Math.round(total * basisPoints / 10000)
    : Math.round((locked ? Number(summary.commission_amount) : display.convert(Number(summary.checkout_commission), source)) * 100);
  if (!Number.isSafeInteger(commission) || commission < 0 || commission > total) return null;
  const formatted = display.formatExact(commission / 100, currency);
  return {
    commission: formatted,
    payable: !summary.commission_reversed && !summary.commission_estimate &&
      Number(summary.commission_payable) === Number(summary.commission_amount) ? formatted : null,
    afterCommission: display.formatExact((total - commission) / 100, currency),
  };
}
