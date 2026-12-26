"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LuArrowRight as ArrowRight, LuBanknote as Banknote, LuCoins as Coins } from "react-icons/lu";
import api from "@/lib/api/client";
import { useAuthContext } from "@/providers/AuthProvider";
import { useToast } from "@/hooks/useToast";
import { useCurrency } from "@/hooks/useCurrency";

import type { CommissionTotals } from "@/lib/api/services/affiliateService";
type CommissionSummary = { commissions_by_currency?: CommissionTotals[] };

export default function CommissionsPage() {
  const toast = useToast();
  const { formatTotal } = useCurrency();
  const { dashboard } = useAuthContext();
  const affiliateId = dashboard?.user?.affiliate_id ?? null;
  const [summary, setSummary] = useState<CommissionSummary>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!affiliateId) { setLoading(false); return; }
    async function load() {
      setLoading(true);
      try {
        const res = await api.get(`/affiliates/${affiliateId}/commissions`);
        setSummary(res.data?.data ?? res.data ?? {});
      } catch {
        toast.error("Could not load commission data.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [affiliateId, toast]);

  const fmt = (field: Exclude<keyof CommissionTotals, "currency">) =>
    summary.commissions_by_currency
      ? formatTotal(summary.commissions_by_currency.map(row => ({ amount: row[field], currency: row.currency })))
      : "-";

  const cards = [
    { label: "Total Commission Earned", value: fmt("total_commission"), color: "text-purple-700 bg-purple-50", icon: Coins },
    { label: "Available for Payout", value: fmt("available_commission"), color: "text-sky-700 bg-sky-50", icon: Coins },
    { label: "Commission Paid Out", value: fmt("paid_commission"), color: "text-emerald-700 bg-emerald-50", icon: Banknote },
    { label: "Pending Commission", value: fmt("pending_commission"), color: "text-amber-700 bg-amber-50", icon: Coins },
  ];

  return (
    <div className="p-6 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-dash-text">Commissions</h1>
        <p className="mt-1 text-sm text-dash-muted">Your commission earnings summary and breakdown.</p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="animate-pulse h-28 rounded-xl border border-dash-border bg-white" />)}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ label, value, color, icon: Icon }) => (
            <div key={label} className="rounded-xl border border-dash-border bg-white p-6 shadow-sm">
              <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${color}`}><Icon size={20} /></div>
              <p className="text-xs font-bold uppercase text-dash-muted">{label}</p>
              <p className="mt-2 text-2xl font-black text-dash-text">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 rounded-xl border border-dash-border bg-white p-6 shadow-sm">
        <h2 className="mb-2 font-bold text-dash-text">Commission Structure</h2>
        <p className="text-sm text-dash-muted">Commissions are payable only on eligible bookings made directly through Tourvaa for products listed as Tourvaa products. Bookings made through third-party platforms, including Viator, are not eligible, even if the same or similar experience is listed on Tourvaa.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/affiliate/conversions" className="inline-flex items-center gap-2 rounded-xl border border-dash-border px-4 py-2.5 text-sm font-bold text-dash-body hover:bg-dash-bg-muted">
            View Conversions <ArrowRight size={14} />
          </Link>
          <Link href="/affiliate/payouts" className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-700">
            View Payouts <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}
