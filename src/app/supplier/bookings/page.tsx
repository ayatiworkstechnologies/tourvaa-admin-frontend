"use client";

import { supplierPayableDisplay, type BookingCurrencySnapshot } from "@/lib/utils/bookingCurrency";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LuCircleAlert as AlertCircle, LuCalendarCheck as CalendarCheck, LuCircleCheckBig as CheckCircle2, LuClock3 as Clock3, LuEye as Eye, LuFilter as Filter, LuCircleX as XCircle } from "react-icons/lu";
import axios from "axios";
import api from "@/lib/api/client";
import DataTable, { DataTableColumn } from "@/components/ui/DataTable";
import DatePicker from "@/components/ui/DatePicker";
import { SupplierMetric, SupplierPageHeader, SupplierPageShell, SupplierSection } from "@/components/supplier/SupplierPage";
import { useCurrency } from "@/hooks/useCurrency";
import { useToast } from "@/hooks/useToast";

type Booking = {
  id: number;
  booking_code: string;
  tour_name?: string;
  tour_title?: string;
  tour_date?: string;
  travel_date?: string;
  num_travellers?: number;
  total_pax?: number;
  total_travellers?: number;
  booking_status: string;
  payment_status?: string;
  pricing_snapshot?: BookingCurrencySnapshot;
  supplier_payment_summary?: { payment_status?: string; net_payable: string; currency: string } | null;
  report_records?: import("@/lib/api/services/bookingService").RecordedPayments;
  supplier_acceptance_status?: string;
  cancellation_source?: string | null;
  amount_pending?: string | number;
  payment_due_date?: string | null;
  final_amount?: string | number;
  total_amount?: string | number;
  currency?: string;
};

function toDateInputValue(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

type SupplierStatusOption = {
  value: string;
  label: string;
  booking_status?: string;
  supplier_acceptance_status?: string;
  cancellation_source?: string;
};

const SUPPLIER_STATUS_OPTIONS: SupplierStatusOption[] = [
  { value: "", label: "All Statuses" },
  { value: "awaiting_my_decision", label: "Awaiting My Decision", supplier_acceptance_status: "pending" },
  { value: "confirmed", label: "Confirmed", booking_status: "confirmed" },
  { value: "ongoing", label: "Ongoing", booking_status: "ongoing" },
  { value: "completed", label: "Completed", booking_status: "completed" },
  { value: "cancelled_by_supplier", label: "Cancelled by Supplier", booking_status: "supplier_reassignment_required", cancellation_source: "supplier_reassignment" },
  { value: "cancelled_by_tourvaa", label: "Cancelled by Tourvaa", booking_status: "cancelled", cancellation_source: "tourvaa_admin,system_expiry" },
  { value: "declined", label: "Declined", booking_status: "declined" },
];

function supplierBookingStatus(booking: Booking) {
  if (booking.supplier_acceptance_status === "pending") return "Awaiting My Decision";
  if (booking.booking_status === "supplier_reassignment_required" && booking.cancellation_source === "supplier_reassignment") {
    return "Cancelled by Supplier";
  }
  if (booking.booking_status === "cancelled") {
    return booking.cancellation_source === "supplier_request" ? "Cancelled by Supplier" : "Cancelled by Tourvaa";
  }
  const status = (booking.booking_status || "").toLowerCase();
  if (["confirmed", "ready_to_travel", "upcoming", "postponed", "supplier_accepted"].includes(status)) return "Confirmed";
  if (status === "ongoing") return "Ongoing";
  if (status === "completed") return "Completed";
  if (status === "declined") return "Cancelled by Tourvaa";
  return status ? status.replaceAll("_", " ") : "-";
}

function statusColors(s: string) {
  const v = (s || "").toLowerCase();
  if (["confirmed", "completed", "paid"].includes(v))
    return "bg-emerald-50 text-emerald-700";
  if (["pending", "pending_payment", "payment_authorized", "pending_supplier_acceptance"].includes(v))
    return "bg-amber-50 text-amber-700";
  if (["cancelled", "declined", "failed"].includes(v))
    return "bg-red-50 text-red-600";
  return "bg-slate-50 text-slate-600";
}

function paymentColors(s: string) {
  const v = (s || "").toLowerCase();
  if (["paid", "completed"].includes(v)) return "bg-emerald-50 text-emerald-700";
  if (["pending", "partial"].includes(v)) return "bg-amber-50 text-amber-700";
  if (["failed", "refunded"].includes(v)) return "bg-red-50 text-red-600";
  return "bg-slate-50 text-slate-600";
}

export default function SupplierBookingsPage() {
  const currencyDisplay = useCurrency();
  function supplierNet(booking: Parameters<typeof supplierPayableDisplay>[0]) {
    const { formatted, recorded } = supplierPayableDisplay(booking, currencyDisplay);
    return formatted === recorded ? formatted : <span title={`Recorded settlement amount: ${recorded}`}>{formatted}</span>;
  }
  const toast = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [savingDueDateId, setSavingDueDateId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [initialQueryApplied, setInitialQueryApplied] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const limit = 10;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string | number> = { limit, page };
      const selected = SUPPLIER_STATUS_OPTIONS.find((option) => option.value === statusFilter);
      if (selected?.booking_status) params.booking_status = selected.booking_status;
      if (selected?.supplier_acceptance_status) params.supplier_acceptance_status = selected.supplier_acceptance_status;
      if (selected?.cancellation_source) params.cancellation_source = selected.cancellation_source;
      const res = await api.get("/bookings", { params });
      const data = res.data;
      setBookings(data?.items ?? data?.data ?? data ?? []);
      setTotal(data?.total ?? 0);
      setStatusCounts(data?.status_counts ?? {});
      setTotalPages(data?.total_pages ?? Math.max(1, Math.ceil(Number(data?.total ?? 0) / Number(data?.limit ?? limit))));
    } catch {
      setError("Failed to load bookings. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    const requestedStatus = new URLSearchParams(window.location.search).get("status") || "";
    if (SUPPLIER_STATUS_OPTIONS.some((option) => option.value === requestedStatus)) {
      setStatusFilter(requestedStatus);
    }
    setInitialQueryApplied(true);
  }, []);

  useEffect(() => {
    if (initialQueryApplied) void load();
  }, [initialQueryApplied, load]);

  const handleFilterChange = (val: string) => {
    setStatusFilter(val);
    setPage(1);
  };

  const handleDueDateChange = async (bookingId: number, value: string) => {
    if (!value) return;
    setSavingDueDateId(bookingId);
    try {
      const res = await api.patch(`/supplier/bookings/${bookingId}/due-date`, { due_date: value });
      const updated = res.data?.data;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, payment_due_date: updated?.payment_due_date ?? value } : b)));
      toast.success("Due date updated.");
    } catch (err: unknown) {
      const message = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      toast.error(message || "Could not update due date. Please try again.");
    } finally {
      setSavingDueDateId(null);
    }
  };

  const stats = [
    { label: "Total Bookings", value: Object.keys(statusCounts).length ? Object.values(statusCounts).reduce((sum, count) => sum + count, 0) : total, icon: CalendarCheck, tone: "bg-emerald-50 text-emerald-700", note: "All supplier bookings" },
    { label: "Confirmed / Ongoing", value: (statusCounts.confirmed ?? 0) + (statusCounts.ongoing ?? 0), icon: CheckCircle2, tone: "bg-sky-50 text-sky-700", note: "Active operations" },
    { label: "Awaiting Action", value: (statusCounts.payment_authorized ?? 0) + (statusCounts.pending_supplier_acceptance ?? 0), icon: Clock3, tone: "bg-amber-50 text-amber-700", note: "Review required" },
    { label: "Cancelled / Declined", value: (statusCounts.cancelled ?? 0) + (statusCounts.declined ?? 0), icon: XCircle, tone: "bg-rose-50 text-rose-700", note: "Closed without travel" },
  ];

  const columns: DataTableColumn<Booking>[] = [
    {
      key: "no",
      header: "No",
      className: "w-20 font-bold text-dash-muted",
      render: (_row, index) => (page - 1) * limit + index + 1,
    },
    { key: "booking_code", header: "Booking", className: "font-mono text-xs text-dash-muted", render: (b) => b.booking_code },
    { key: "tour", header: "Tour", className: "max-w-[200px]", render: (b) => <p className="truncate font-semibold text-dash-text">{b.tour_name ?? b.tour_title ?? "-"}</p> },
    { key: "travel_date", header: "Travel Date", className: "whitespace-nowrap text-dash-muted", render: (b) => b.tour_date ?? b.travel_date ?? "-" },
    { key: "travellers", header: "Travellers", className: "text-center text-dash-muted", render: (b) => b.total_travellers ?? b.num_travellers ?? b.total_pax ?? "-" },
    { key: "status", header: "Booking Status", className: "min-w-[10.5rem] whitespace-nowrap", render: (b) => <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold capitalize ${statusColors(b.booking_status)}`}>{supplierBookingStatus(b)}</span> },
    { key: "payment", header: "Supplier Payment Status", render: (b) => {
      const status = b.supplier_payment_summary?.payment_status;
      const recorded = b.report_records?.supplier?.status;
      return <div className="space-y-1">
        {recorded && <p className="text-xs font-bold capitalize">Recorded {recorded.replaceAll("_", " ")}</p>}
        {recorded && <span className="text-xs text-dash-muted">Settlement </span>}
        {status ? <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${paymentColors(status)}`}>{status.replaceAll("_", " ")}</span> : <span className="text-xs text-dash-subtle">-</span>}
      </div>;
    } },
    {
      key: "due_date",
      header: "Due Date",
      render: (b) => {
        const canEdit = b.supplier_acceptance_status === "accepted" && Number(b.amount_pending || 0) > 0;
        if (!canEdit) return <span className="text-xs text-dash-subtle">-</span>;
        return (
          <DatePicker
            value={toDateInputValue(b.payment_due_date)}
            onChange={(value) => void handleDueDateChange(b.id, value)}
            disabled={savingDueDateId === b.id}
            clearable={false}
            placeholder="Set due date"
            className="w-40"
            buttonClassName="min-h-9 py-1.5 text-xs"
            accent="teal"
          />
        );
      },
    },
    { key: "amount", header: "Supplier Net Payable", className: "whitespace-nowrap font-semibold text-dash-text", render: (b) => supplierNet(b) },
  ];

  return (
    <SupplierPageShell>
      <SupplierPageHeader
        title="Bookings"
        description="Review new requests, confirm paid bookings, and manage every active traveller departure."
        icon={CalendarCheck}
        eyebrow="Booking Operations"
      />

      {/* Stats */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon, tone, note }) => (
          <SupplierMetric key={label} label={label} value={value} icon={icon} tone={tone} note={note} />
        ))}
      </div>

      {/* Filters */}
      <SupplierSection className="mt-4">
      <div className="flex flex-col gap-3 border-b border-[#E5EFE9] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Filter size={18} className="text-dash-subtle" />
          <select
            value={statusFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="rounded-xl border border-[#D5E6DB] bg-white px-4 py-2.5 text-sm font-bold text-[#365545] outline-none focus:border-[#16833A] focus:ring-4 focus:ring-emerald-50"
          > 
            {SUPPLIER_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        {total > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700">
            <span>{total} booking{total !== 1 ? "s" : ""}</span>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="m-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
          <span className="flex items-center gap-2">
            <AlertCircle size={16} />
            {error}
          </span>
          <button
            type="button"
            onClick={load}
            className="text-xs font-bold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      {loading && (
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      )}
      {!loading && !error && (
        <div>
          <DataTable
            ariaLabel="Bookings table"
            columns={columns}
            rows={bookings}
            loading={loading}
            page={page}
            pageSize={limit}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            emptyTitle="No bookings found"
            emptyDescription={statusFilter ? "Try clearing the filter to see all bookings." : "Bookings for your tours will appear here."}
            actions={(b) => (
              <Link
                href={`/supplier/bookings/${b.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dash-border/80 bg-white px-3 py-1.5 text-xs font-bold text-dash-body shadow-sm hover:bg-[#F3F8FC] hover:text-dash-brand transition-all"
              >
                <Eye size={14} />
                View
              </Link>
            )}
          />
        </div>
      )}
      </SupplierSection>
    </SupplierPageShell>
  );
}
