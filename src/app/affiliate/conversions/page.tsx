"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api/client";
import { useAuthContext } from "@/providers/AuthProvider";
import { useToast } from "@/hooks/useToast";
import DataTable, { DataTableColumn } from "@/components/ui/DataTable";
import { useCurrency } from "@/hooks/useCurrency";

type Conversion = { earned_amount?: string; receipt_base?: string; commission_cap_reduction?: string | null; commission_before_cap?: string | null; recorded_status?: string; id: number; booking_code?: string; booking_amount?: string; commission_percentage?: number; commission_amount: string; currency: string; status: string; created_at?: string };

function statusCls(s: string) {
  const v = (s || "").toLowerCase();
  if (["approved", "paid"].includes(v)) return "bg-emerald-50 text-emerald-700";
  if (["pending"].includes(v)) return "bg-amber-50 text-amber-700";
  return "bg-slate-50 text-slate-600";
}

export default function ConversionsPage() {
  const toast = useToast();
  const { code: displayCurrency, formatTotal, format } = useCurrency();
  const { dashboard } = useAuthContext();
  const affiliateId = dashboard?.user?.affiliate_id ?? null;
  const [conversions, setConversions] = useState<Conversion[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const totalCommission = formatTotal(conversions.map(row => ({
    amount: row.earned_amount ?? row.commission_amount, currency: row.currency,
  })));

  useEffect(() => {
    if (!affiliateId) { setLoading(false); return; }
    async function load() {
      setLoading(true);
      try {
        const res = await api.get(`/affiliates/${affiliateId}/conversions`, { params: { limit, page } });
        const data = res.data?.data ?? res.data ?? {};
        setConversions(Array.isArray(data) ? data : data.items ?? []);
        setTotal(data.total ?? (Array.isArray(data) ? data.length : 0));
      } catch {
        toast.error("Could not load conversions.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [affiliateId, page, toast]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const columns: DataTableColumn<Conversion>[] = [
    {
      key: "no",
      header: "No",
      className: "w-20 font-bold text-dash-muted",
      render: (_row, index) => (page - 1) * limit + index + 1,
    },
    { key: "date", header: "Date", className: "text-xs text-dash-body", render: (c) => c.created_at ? new Date(c.created_at).toLocaleDateString() : "-" },
    { key: "booking", header: "Booking", className: "font-mono text-xs text-dash-body", render: (c) => c.booking_code || `#${c.id}` },
    { key: "booking_amount", header: "Commission Base", className: "text-xs text-dash-body", render: (c) => c.receipt_base != null ? format(c.receipt_base, c.currency || "USD") : format(c.booking_amount, c.currency || "USD") },
    { key: "commission_perc", header: "Commission %", className: "text-xs text-dash-body", render: (c) => `${c.commission_percentage ?? "-"}%` },
    { key: "commission", header: "Commission", className: "text-sm font-bold text-purple-700", render: (c) => (
      <>
        {c.earned_amount != null ? format(c.earned_amount, c.currency || "USD") : format(c.commission_amount, c.currency || "USD")}
        {c.earned_amount != null && Number(c.earned_amount) !== Number(c.commission_amount) && (
          <span className="block text-xs text-dash-muted">Recorded {format(c.commission_amount, c.currency || "USD")}</span>
        )}
        {c.earned_amount == null && c.commission_before_cap && <span className="block text-xs text-amber-800">
          Commission cap applied · Before cap {format(c.commission_before_cap, c.currency || "USD")}
          {c.commission_cap_reduction && <> / Reduction {format(c.commission_cap_reduction, c.currency || "USD")}</>}
        </span>}
      </>
    ) },
    { key: "recorded_status", header: "Recorded payout", render: (c) => <span className="capitalize">{c.recorded_status || "—"}</span> },
    { key: "status", header: "Status", render: (c) => <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusCls(c.status)}`}>{c.status}</span> },
  ];

  return (
    <div className="p-6 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-dash-text">Conversions</h1>
        <p className="mt-1 text-sm text-dash-muted">Attributed bookings appear after their first successful payment. They remain pending until completion and payout eligibility.</p>
      </div>

      {!loading && conversions.length > 0 && (
        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          {[
            { label: "Total Conversions", value: total },
            { label: `Commission on this page (${displayCurrency})`, value: totalCommission },
            { label: "Pending", value: conversions.filter(c => c.status === "pending").length },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-dash-border bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase text-dash-muted">{label}</p>
              <p className="mt-2 text-2xl font-black text-dash-text">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-dash-border bg-white shadow-sm p-0">
        <DataTable
          ariaLabel="Conversions"
          columns={columns}
          rows={conversions}
          loading={loading}
          page={page}
          pageSize={limit}
          total={total}
          totalPages={totalPages}
          onPageChange={setPage}
          emptyTitle="No conversions yet"
          emptyDescription="When someone books through your referral link, it appears here."
        />
      </div>
    </div>
  );
}
