"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  LuBriefcaseBusiness as BriefcaseBusiness,
  LuBuilding2 as Building2,
  LuCalendarDays as CalendarDays,
  LuDownload as Download,
  LuEye as Eye,
  LuFileChartColumn as FileChartColumn,
  LuLoaderCircle as LoaderCircle,
  LuPrinter as Printer,
  LuSearch as Search,
  LuUsers as Users,
  LuWalletCards as WalletCards,
  LuX as X,
} from "react-icons/lu";
import ModuleWrapper from "@/components/common/ModuleWrapper";
import DatePicker from "@/components/ui/DatePicker";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useCurrency } from "@/hooks/useCurrency";
import { useToast } from "@/hooks/useToast";
import { useAuthContext } from "@/providers/AuthProvider";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";
import {
  AudienceOption,
  ReportRecord,
  saveReportStatus,
  AudienceBookingDetail,
  AudienceReportDetail,
  AudienceReportRow,
  exportAudienceReport,
  getAudienceOptions,
  getAudienceReport,
  getAudienceReportDetail,
  ReportAudience,
} from "@/lib/api/services/reportService";

function partyId(row: AudienceReportRow) {
  return "supplier_id" in row ? row.supplier_id : "agent_id" in row ? row.agent_id :
    "affiliate_id" in row ? row.affiliate_id : row.customer_id;
}

function partyName(row: AudienceReportRow) {
  return "supplier_name" in row ? row.supplier_name : "agent_name" in row ? row.agent_name :
    "affiliate_name" in row ? row.affiliate_name : row.customer_name;
}

function reportColumns(audience: ReportAudience): [keyof AudienceReportRow, string][] {
  if (audience === "supplier") return [
    ["completed_bookings", "Completed bookings"], ["amount", "Total booking value"],
    ["completed_value", "Completed booking value"], ["partner_earnings", "Supplier net earnings"],
    ["supplier_deposit", "Deposit"],
    ["supplier_payable", "Supplier net payable"],
  ];
  if (audience === "customer") return [["amount", "Booking value"], ["paid", "Paid"], ["pending", "Pending"], ["overdue", "Overdue"]];
  return [
    ["amount", "Booking value"], ["paid", audience === "agent" ? "Paid by agent" : "Paid by customer"],
    ["overdue", "Overdue"], ["commission_earned", "Commission earned"], ["commission_overdue", "Outstanding payment"],
  ];
}

function ReportStatusControl({ booking, audience, party, editable, money, onSaved }: {
  booking: AudienceBookingDetail;
  audience: ReportAudience;
  party: number;
  editable: boolean;
  money: (value: string | number) => string;
  onSaved: (record: ReportRecord, depositChanged: boolean) => void;
}) {
  const toast = useToast();
  const saved = booking.recorded_payment;
  const [deposit, setDeposit] = useState(saved?.deposit ?? "0.00");
  const supplier = audience === "supplier";
  const agent = audience === "agent";
  const [depositReference, setDepositReference] = useState(saved?.deposit_reference ?? "");
  const refChanged = agent && Number(deposit) > 0 && depositReference.trim() !== (saved?.deposit_reference ?? "");
  const depositChanged = (supplier || agent) && Number(deposit) !== Number(saved?.deposit ?? 0);
  const currency = booking.deposit_currency ?? booking.currency;
  const [status, setStatus] = useState<ReportRecord["status"]>(saved?.status ?? "pending");
  const [reference, setReference] = useState(saved?.reference ?? "");
  const [saving, setSaving] = useState(false);
  const label = audience === "customer" || agent ? "Payment" : "Payout";
  async function save() {
    setSaving(true);
    try {
      onSaved(await saveReportStatus(booking.booking_id, audience, party, {
        status, reference: reference.trim(),
        ...(refChanged ? { deposit_reference: depositReference.trim() } : {}),
        ...(depositChanged ? { deposit, deposit_currency: currency } : {}),
      }), depositChanged);
      toast.success("Report updated. Transactions and approvals are unchanged.");
    } catch (reason) {
      toast.error(getApiErrorMessage(reason) || "Could not record the status.");
    } finally {
      setSaving(false);
    }
  }
  const controls = editable && (
    <fieldset disabled={saving} className="mt-2 grid min-w-0 gap-2 print:hidden">
          <select aria-label={`Payment status for ${booking.booking_code}`} className="min-w-0 rounded border p-2" value={status}
            onChange={(event) => setStatus(event.target.value as ReportRecord["status"])}>
            <option value="pending">Pending</option><option value="paid">Paid</option>{(supplier || agent) && <option value="partially_paid">{agent ? "Paid Partially" : "Partially Paid"}</option>}<option value="overdue">Overdue</option>
          </select>
          <input aria-label={`Reference for ${booking.booking_code}`} placeholder="Reference required" className="min-w-0 rounded border p-2" maxLength={128}
            value={reference} onChange={(event) => setReference(event.target.value)} />
          <button type="button" className="rounded bg-dash-brand p-2 text-white disabled:opacity-50"
            disabled={!reference.trim() || ((supplier || agent) && (!deposit || Number(deposit) < 0)) || (!depositChanged && !refChanged && status === saved?.status && reference.trim() === saved.reference)} onClick={save}>
            {saving ? "Saving…" : "Save record"}
          </button>
        </fieldset>
  );
  const depositCell = (
        <td className="px-4 py-4">
          <p>{money((agent ? booking.agent_deposit : booking.supplier_deposit) ?? 0)}</p>
          {editable && <label className="mt-2 block text-xs print:hidden">Total deposit ({currency})
            <input aria-label={`Deposit for ${booking.booking_code} (${currency})`} type="number" min="0" step="0.01"
              disabled={saving} className="mt-1 block w-32 rounded border p-2" value={deposit}
              onChange={event => setDeposit(event.target.value)} />
          </label>}
          {agent && saved?.deposit_reference && <p className="break-all">{saved.deposit_reference}</p>}
          {agent && editable && <label className="mt-2 block text-xs print:hidden">Deposit reference
            <input aria-label={`Deposit reference for ${booking.booking_code}`} maxLength={128}
              disabled={saving || !(Number(deposit) > 0)} className="mt-1 block w-32 rounded border p-2"
              value={depositReference} onChange={event => setDepositReference(event.target.value)} />
          </label>}
        </td>
  );
  const paymentCell = (
      <td className="px-4 py-4">
    <div className="min-w-44 space-y-1 text-xs">
      {audience === "customer" && <div>Booking <StatusBadge value={booking.payment_status} /></div>}
      <p>Recorded {label.toLowerCase()} <strong className="capitalize">{(saved?.status ?? "pending").replaceAll("_", " ")}</strong></p>
      {saved && <p className="break-all">{saved.reference}</p>}
      {controls}
    </div>
      </td>
  );
  if (agent) return <>
    {paymentCell}
    <td className="px-4 py-4 font-bold">{money(booking.booking_value)}</td>
    {depositCell}
    <td className="px-4 py-4">{money(booking.pending)}</td>
  </>;
  return <>
    {supplier && <>{depositCell}
        <td className="px-4 py-4 font-bold">{money(booking.supplier_payable ?? 0)}</td>
    </>}
    {paymentCell}
  </>;
}

const AUDIENCES: Array<{ value: ReportAudience; label: string; description: string; icon: typeof Building2 }> = [
  { value: "supplier", label: "Supplier", description: "Net earnings and completed bookings", icon: Building2 },
  { value: "agent", label: "Agent", description: "Sales and commissions", icon: BriefcaseBusiness },
  { value: "affiliate", label: "Affiliate", description: "Referrals and commissions", icon: WalletCards },
  { value: "customer", label: "Customer", description: "Bookings, spend and pending", icon: Users },
];

const AUDIENCE_DETAIL_COPY: Record<ReportAudience, { title: string; valueLabel: string; explanation: string; flow: string[] }> = {
  supplier: {
    title: "Supplier end-to-end report",
    valueLabel: "Supplier net earnings",
    explanation: "Net earnings include all eligible bookings. Net payable is net earnings less recorded deposits. Enter the cumulative deposit in the supplier currency and save with a reference. Cancelled bookings are shown separately.",
    flow: ["Bookings overview", "Booking values", "Payments", "Revenue"],
  },
  agent: {
    title: "Agent end-to-end report",
    valueLabel: "Agent commission earned",
    explanation: "Paid by agent uses the higher of the recorded payment and cumulative deposit. Enter the deposit in booking currency with its reference. Only active, approved agents and eligible bookings are included. Cancelled bookings are excluded. Overdue is the agent balance past its due date. Outstanding payment is the unpaid commission on completed tours.",
    flow: ["Agent bookings", "Agent payments & receivables", "Agent commission & payables", "Tourvaa revenue"],
  },
  affiliate: {
    title: "Affiliate end-to-end report",
    valueLabel: "Affiliate commission earned",
    explanation: "Only eligible referred bookings are included. Overdue is the customer balance past its due date. Outstanding payment is unpaid commission eligible for payout after the 24-hour post-tour window.",
    flow: ["Referred bookings", "Affiliate payments & receivables", "Affiliate commission", "Tourvaa revenue"],
  },
  customer: {
    title: "Customer end-to-end report",
    valueLabel: "Customer paid",
    explanation: "Only direct customer bookings are included. Overdue is the part of the pending balance past its payment deadline. Cancelled bookings are excluded.",
    flow: ["Bookings", "Customer payments", "Payables", "Tourvaa revenue"],
  },
};

function inputDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function readable(value: string | null | undefined) {
  return (value || "Not provided").replaceAll("_", " ");
}

function StatusBadge({ value }: { value: string }) {
  const positive = ["active", "approved", "verified"].includes(value.toLowerCase());
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ${positive ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{readable(value)}</span>;
}

export default function CreateReportPage() {
  const today = useMemo(() => new Date(), []);
  const initialStart = useMemo(() => {
    const date = new Date(today);
    date.setDate(date.getDate() - 30);
    return inputDate(date);
  }, [today]);
  const { code, formatExact } = useCurrency();
  const [reportCurrency, setReportCurrency] = useState(code);
  const money = (value: string | number) => formatExact(value, reportCurrency);
  const { hasPermission } = useAuthContext();
  const toast = useToast();
  const [audience, setAudience] = useState<ReportAudience>("supplier");
  const [entityId, setEntityId] = useState("");
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(inputDate(today));
  const [options, setOptions] = useState<AudienceOption[]>([]);
  const [rows, setRows] = useState<AudienceReportRow[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | "csv" | null>(null);
  const [request, setRequest] = useState<{
    audience: ReportAudience; id?: number; start: string; end: string;
  } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const hasRun = request?.audience === audience && reportCurrency === code && !running && !error;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "bookings" | "amount">("amount");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<AudienceReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatus, setBookingStatus] = useState("");
  const detailRef = useRef<HTMLDivElement>(null);
  const pageSize = 10;
  const canExport = hasPermission("reports.export") || hasPermission("reports.admin");

  function invalidateReport() {
    setRows([]);
    setRequest(null);
    setDetailId(null);
    setRunning(false);
    setDetailLoading(false);
    setDetail(null);
    setDetailError("");
    setPage(1);
    setError("");
  }

  useEffect(() => {
    let active = true;
    setEntityId("");
    invalidateReport();
    setSearch("");
    setStatusFilter("");
    setDetail(null);
    setPage(1);
    setOptionsLoading(true);
    getAudienceOptions(audience)
      .then((items) => { if (active) setOptions(items); })
      .catch((reason: unknown) => { if (active) setError(getApiErrorMessage(reason) || `Could not load ${audience} list.`); })
      .finally(() => { if (active) setOptionsLoading(false); });
    return () => { active = false; };
  // The selected report group defines the entity list and invalidates any
  // previous result so exports and drill-downs cannot use stale filters.
  }, [audience]);

  const selectedName = options.find((item) => String(item.id) === entityId)?.name;
  const dateError = !startDate || !endDate ? "Choose both start and end dates." : startDate > endDate ? "Start date must be before the end date." : "";

  function runReport() {
    if (dateError) { setError(dateError); return; }
    setDetailId(null);
    setDetailLoading(false);
    setDetail(null);
    setPage(1);
    setRequest({ audience, id: entityId ? Number(entityId) : undefined, start: startDate, end: endDate });
  }

  // Fetch fresh server conversions on a currency change. An older response
  // must never replace the selected currency's totals or booking lines.
  useEffect(() => {
    if (!request) return;
    let active = true;
    setRunning(true);
    setError("");
    setDetail(null);
    setDetailError("");
    getAudienceReport(request.audience, request.id, request.start, request.end, code)
      .then(result => {
        if (!active) return;
        setRows(result);
        setReportCurrency(code);
      })
      .catch(reason => {
        if (!active) return;
        setRows([]);
        setError(getApiErrorMessage(reason) || "Could not create this report. Please check the filters and try again.");
      })
      .finally(() => { if (active) setRunning(false); });
    return () => { active = false; };
  }, [request, code]);

  function openDetail(row: AudienceReportRow) {
    setDetailId(partyId(row));
    setBookingSearch("");
    setBookingStatus("");
    requestAnimationFrame(() => detailRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }));
  }

  useEffect(() => {
    if (!request || !hasRun || detailId === null) return;
    let active = true;
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    getAudienceReportDetail(request.audience, detailId, request.start, request.end, code)
      .then(result => { if (active) setDetail(result); })
      .catch(reason => {
        if (!active) return;
        setDetailLoading(false);
        setDetailId(null);
        setDetailError(getApiErrorMessage(reason) || "Could not load the booking-level report. Please try again.");
      })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [request, detailId, code, hasRun]);

  async function download(format: "xlsx" | "pdf" | "csv") {
    if (dateError || !hasRun || !canExport) return;
    setExporting(format);
    try {
      await exportAudienceReport(audience, entityId ? Number(entityId) : undefined, startDate, endDate, format, reportCurrency);
      toast.success(`${format.toUpperCase()} report downloaded.`);
    } catch (reason) {
      toast.error(getApiErrorMessage(reason) || "Could not export this report.");
    } finally {
      setExporting(null);
    }
  }

  const filteredRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows
      .filter((row) => {
        const id = partyId(row);
        const name = partyName(row);
        const matchesSearch = !needle || [id, name, row.code, row.email, row.phone].some((value) => String(value || "").toLowerCase().includes(needle));
        const matchesStatus = !statusFilter || row.status === statusFilter || row.approval_status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((left, right) => {
        if (sortBy === "bookings") return Number(right.bookings) - Number(left.bookings);
        if (sortBy === "amount") return Number(right.amount) - Number(left.amount);
        const leftName = partyName(left);
        const rightName = partyName(right);
        return leftName.localeCompare(rightName);
      });
  }, [rows, search, statusFilter, sortBy]);
  const totalBookings = filteredRows.reduce((sum, row) => sum + Number(row.bookings || 0), 0);
  const totalValue = filteredRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const approvedRecords = filteredRows.filter((row) => ["approved", "verified"].includes(row.approval_status?.toLowerCase())).length;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
  const availableStatuses = useMemo(() => Array.from(new Set(rows.flatMap((row) => [row.status, row.approval_status]).filter(Boolean))).sort(), [rows]);
  const detailBookings = useMemo(() => {
    if (!detail) return [];
    const needle = bookingSearch.trim().toLowerCase();
    return detail.bookings.filter((booking) => {
      const matchesSearch = !needle || [booking.booking_code, booking.tour_name, booking.customer_name].some((value) => String(value || "").toLowerCase().includes(needle));
      return matchesSearch && (!bookingStatus || (audience === "supplier" ? booking.recorded_payment?.status ?? "pending" : booking.booking_status) === bookingStatus);
    });
  }, [detail, bookingSearch, bookingStatus, audience]);
  const detailName = detail ? (partyName(detail.identity)) : "";
  const paymentOptions = audience === "supplier" || audience === "agent" ? ["pending", "paid", "partially_paid", "overdue"] : ["pending", "paid", "overdue"];
  const detailBookingStatuses = audience === "supplier" ? paymentOptions : detail ? Array.from(new Set(detail.bookings.map((booking) => booking.booking_status))).sort() : [];
  const columns = reportColumns(audience);
  const supplierReport = audience === "supplier";
  const partnerReport = audience === "agent" || audience === "affiliate";
  const customerReport = audience === "customer";
  const summaryCards = [
    { label: `${audience}s included`, value: filteredRows.length },
    { label: "Approved / verified", value: approvedRecords },
    { label: "Total bookings", value: totalBookings },
    ...(!supplierReport ? [{ label: "Total booking value", value: money(totalValue) }] : []),
    ...columns.filter(([key]) => supplierReport ? key !== "supplier_deposit" : key !== "amount").map(([key, label]) => {
      const total = filteredRows.reduce((sum, row) => sum + Number(row[key] ?? 0), 0);
      return { label, value: key === "completed_bookings" ? total : money(total) };
    }),
  ];
  const detailCopy = AUDIENCE_DETAIL_COPY[audience];
  const partnerEarningsLabel = detailCopy.valueLabel;
  const paymentBreakdown = paymentOptions.map(status => ({
        status,
        count: detail?.bookings.filter(item => (item.recorded_payment?.status ?? "pending") === status).length ?? 0,
      }));

  useEffect(() => { setPage(1); }, [search, statusFilter, sortBy]);

  return (
    <ModuleWrapper title="Create Report" requiredPermission="reports.view">
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold text-dash-brand">Report builder</p>
            <h1 className="mt-1 text-[28px] font-black tracking-tight text-dash-text">Create a focused report</h1>
            <p className="mt-1 max-w-2xl text-sm text-dash-muted">Select a date range and report group, then view everyone or narrow the result to one record. Booking rows, totals and exports use the currency selected in the header.</p>
          </div>
          {hasRun && <div className="flex flex-wrap gap-2 print:hidden"><button type="button" onClick={() => window.print()} disabled={rows.length === 0} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-dash-border bg-white px-4 text-sm font-bold text-dash-text transition hover:border-dash-brand hover:text-dash-brand active:translate-y-px disabled:opacity-50"><Printer size={17} /> Print</button>{canExport && (["xlsx", "pdf", "csv"] as const).map((format) => <button key={format} type="button" onClick={() => void download(format)} disabled={Boolean(exporting) || rows.length === 0} className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition active:translate-y-px disabled:opacity-50 ${format === "xlsx" ? "bg-dash-brand text-white hover:bg-dash-brand-hover" : "border border-dash-border bg-white text-dash-text hover:border-dash-brand hover:text-dash-brand"}`}>{exporting === format ? <LoaderCircle className="animate-spin" size={17} /> : <Download size={17} />} {format === "xlsx" ? "Excel" : format.toUpperCase()}</button>)}</div>}
        </div>

        <section className="overflow-hidden rounded-2xl border border-dash-border-soft bg-white shadow-[0_8px_30px_-24px_rgba(23,92,211,.35)]">
          <div className="grid border-b border-dash-border-soft lg:grid-cols-[1.15fr_1fr]">
            <div className="p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2 text-sm font-black text-dash-text"><FileChartColumn size={18} className="text-dash-brand" /> Report group</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {AUDIENCES.map((item) => {
                  const Icon = item.icon;
                  const selected = audience === item.value;
                  return (
                    <button key={item.value} type="button" onClick={() => setAudience(item.value)} aria-pressed={selected} className={`rounded-xl border p-4 text-left transition active:translate-y-px ${selected ? "border-dash-brand bg-[#EDF5FF] shadow-[inset_0_0_0_1px_#43A9F6]" : "border-dash-border bg-white hover:border-[#A9CFF0] hover:bg-dash-bg"}`}>
                      <Icon size={19} className={selected ? "text-dash-brand" : "text-dash-muted"} />
                      <p className="mt-3 text-sm font-black text-dash-text">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-dash-muted">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-dash-border-soft bg-dash-bg/60 p-5 sm:p-6 lg:border-l lg:border-t-0">
              <div className="mb-4 flex items-center gap-2 text-sm font-black text-dash-text"><CalendarDays size={18} className="text-dash-brand" /> Date range</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="mb-1.5 block text-xs font-bold text-dash-body">Start date</label><DatePicker value={startDate} maxDate={endDate || undefined} onChange={(value) => { setStartDate(value); invalidateReport(); }} placeholder="Start date" className="w-full" /></div>
                <div><label className="mb-1.5 block text-xs font-bold text-dash-body">End date</label><DatePicker value={endDate} minDate={startDate || undefined} maxDate={inputDate(today)} onChange={(value) => { setEndDate(value); invalidateReport(); }} placeholder="End date" className="w-full" align="right" /></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                {[7, 30, 90].map((days) => <button key={days} type="button" onClick={() => { const start = new Date(today); start.setDate(start.getDate() - days); setStartDate(inputDate(start)); setEndDate(inputDate(today)); invalidateReport(); }} className="rounded-lg border border-dash-border bg-white px-3 py-1.5 text-xs font-bold text-dash-muted transition hover:border-dash-brand hover:text-dash-brand">Last {days} days</button>)}
              </div>
              {dateError && <p className="mt-2 text-xs font-semibold text-red-600">{dateError}</p>}
            </div>
          </div>

          <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-end">
            <div className="flex-1">
              <label htmlFor="report-entity" className="mb-1.5 block text-xs font-bold text-dash-body">{AUDIENCES.find((item) => item.value === audience)?.label}</label>
              <SearchableSelect id="report-entity" value={entityId} onChange={(value) => { setEntityId(value); invalidateReport(); }} disabled={optionsLoading} placeholder={`All ${audience}s`} searchPlaceholder={`Search ${audience}s by name or ID`} options={[{ value: "", label: `All ${audience}s` }, ...options.map((item) => ({ value: String(item.id), label: `${item.name} (ID ${item.id})` }))]} />
              <p className="mt-1.5 text-xs text-dash-subtle">Choose All for a complete list, or select one {audience} for an ID-based report.</p>
            </div>
            <button type="button" onClick={() => void runReport()} disabled={running || optionsLoading || Boolean(dateError)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-dash-brand px-6 text-sm font-black text-white shadow-[0_8px_18px_-10px_rgba(23,92,211,.8)] transition hover:bg-dash-brand-hover active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 lg:w-auto">
              {running ? <LoaderCircle className="animate-spin" size={18} /> : <FileChartColumn size={18} />} Generate report
            </button>
          </div>
        </section>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}

        {hasRun && !error && (
          <section className="space-y-4">
            <p className="text-sm text-dash-muted">{detailCopy.explanation}</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {summaryCards.map((item) => <div key={item.label} className="rounded-xl border border-dash-border-soft bg-white px-5 py-4"><p className="text-xs font-bold text-dash-muted">{item.label}</p><p className="mt-1 text-2xl font-black text-dash-text">{item.value}</p></div>)}
            </div>
            <div className="overflow-hidden rounded-2xl border border-dash-border-soft bg-white">
              <div className="flex flex-col gap-1 border-b border-dash-border-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div><h2 className="font-black text-dash-text">{selectedName || `All ${audience}s`}</h2><p className="text-xs text-dash-muted">Reporting period {startDate} to {endDate} · {reportCurrency}</p></div>
                <p className="text-xs font-bold text-dash-muted">{filteredRows.length} of {rows.length} result{rows.length === 1 ? "" : "s"}</p>
              </div>
              {rows.length > 0 && <div className="grid gap-3 border-b border-dash-border-soft bg-dash-bg/40 p-4 sm:grid-cols-[minmax(220px,1fr)_180px_180px] print:hidden"><label className="relative"><span className="sr-only">Search report</span><Search size={16} className="pointer-events-none absolute left-3 top-3 text-dash-subtle" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, ID, email, phone…" className="h-10 w-full rounded-lg border border-dash-border bg-white pl-9 pr-3 text-sm text-dash-text outline-none focus:border-dash-brand focus:ring-2 focus:ring-blue-100" /></label><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-lg border border-dash-border bg-white px-3 text-sm font-semibold text-dash-body"><option value="">All statuses</option>{availableStatuses.map((status) => <option key={status} value={status}>{readable(status)}</option>)}</select><select aria-label="Sort report" value={sortBy} onChange={(event) => setSortBy(event.target.value as "name" | "bookings" | "amount")} className="h-10 rounded-lg border border-dash-border bg-white px-3 text-sm font-semibold text-dash-body"><option value="amount">Highest value</option><option value="bookings">Most bookings</option><option value="name">Name A to Z</option></select></div>}
              {rows.length === 0 ? <div className="px-5 py-14 text-center"><p className="font-bold text-dash-text">No report data found</p><p className="mt-1 text-sm text-dash-muted">Try a wider date range or choose All {audience}s.</p></div> : filteredRows.length === 0 ? <div className="px-5 py-12 text-center"><p className="font-bold text-dash-text">No matching rows</p><p className="mt-1 text-sm text-dash-muted">Clear the search or status filter to see the full report.</p></div> : (
                <div className="overflow-x-auto"><table className="w-full min-w-[1180px] text-left text-sm"><thead className="bg-dash-bg text-xs text-dash-muted"><tr><th className="px-4 py-3 font-bold">{supplierReport ? "ID / Code" : "ID"}</th><th className="px-4 py-3 font-bold">Name & contact</th><th className="px-4 py-3 font-bold">Status</th><th className="px-4 py-3 font-bold">Bookings</th>{columns.map(([key, label]) => <th key={key} className="px-4 py-3 font-bold">{label}</th>)}<th className="px-4 py-3 text-right font-bold print:hidden">Action</th></tr></thead><tbody className="divide-y divide-dash-border-soft">{visibleRows.map((row) => {
                  const id = partyId(row);
                  const name = partyName(row);
                  return <tr key={id} className="align-top hover:bg-dash-bg/60"><td className="px-4 py-4"><p className="font-black text-dash-text">#{id}</p>{!customerReport && <p className="mt-1 text-xs text-dash-muted">{row.code || "No code"}</p>}</td><td className="px-4 py-4"><p className="font-bold text-dash-text">{name}</p><p className="mt-1 text-xs text-dash-muted">{row.email || "No email"}</p><p className="mt-0.5 text-xs text-dash-subtle">{row.phone || "No phone"}</p></td><td className="px-4 py-4"><StatusBadge value={row.status || "unknown"} /></td><td className="px-4 py-4 font-semibold text-dash-body">{row.bookings}</td>{columns.map(([key]) => <td key={key} className={key === "supplier_payable" ? "px-4 py-4 font-bold text-dash-brand" : "px-4 py-4 font-semibold text-dash-body"}>{key === "completed_bookings" ? row.completed_bookings : money(Number(row[key] ?? 0))}</td>)}<td className="px-4 py-4 text-right print:hidden"><button type="button" onClick={() => void openDetail(row)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dash-border bg-white px-3 text-xs font-black text-dash-brand transition hover:border-dash-brand hover:bg-[#EDF5FF] active:translate-y-px"><Eye size={15} /> View report</button></td></tr>;
                })}</tbody></table></div>
              )}
              {filteredRows.length > pageSize && <div className="flex items-center justify-between border-t border-dash-border-soft px-4 py-3 print:hidden"><p className="text-xs font-semibold text-dash-muted">Page {page} of {totalPages}</p><div className="flex gap-2"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1} className="h-9 rounded-lg border border-dash-border px-3 text-xs font-bold text-dash-body disabled:opacity-40">Previous</button><button type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page === totalPages} className="h-9 rounded-lg border border-dash-border px-3 text-xs font-bold text-dash-body disabled:opacity-40">Next</button></div></div>}
            </div>

            <div ref={detailRef} className="scroll-mt-24">
              {detailLoading && <div className="flex min-h-56 items-center justify-center rounded-2xl border border-dash-border-soft bg-white"><LoaderCircle className="animate-spin text-dash-brand" size={26} /><span className="ml-3 text-sm font-bold text-dash-muted">Building booking-level report...</span></div>}
              {detailError && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700">{detailError}</div>}
              {detail && !detailLoading && (
                <div className="overflow-hidden rounded-2xl border border-dash-border-soft bg-white shadow-[0_16px_50px_-38px_rgba(23,92,211,.55)]">
                  <div className="flex flex-col gap-4 border-b border-dash-border-soft bg-[#F7FBFF] px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-dash-brand">{detailCopy.title}</p>
                      <h2 className="mt-1 text-xl font-black text-dash-text">{detailName}</h2>
                      <p className="mt-1 max-w-3xl text-sm text-dash-muted">{detailCopy.explanation} Reporting period {startDate} to {endDate} · {reportCurrency}.</p>
                    </div>
                    <div className="flex items-center gap-2 print:hidden">
                      <Link href={`/admin/${audience}s/${partyId(detail.identity)}`} className="inline-flex h-10 items-center rounded-lg border border-dash-border bg-white px-3 text-xs font-black text-dash-brand hover:border-dash-brand">Open profile</Link>
                      <button type="button" onClick={() => { setDetailId(null); setDetail(null); }} aria-label="Close detailed report" className="grid h-10 w-10 place-items-center rounded-lg border border-dash-border bg-white text-dash-muted hover:border-dash-brand hover:text-dash-brand"><X size={17} /></button>
                    </div>
                  </div>

                    <div className="grid gap-px bg-dash-border-soft sm:grid-cols-2 xl:grid-cols-4">
                      {(supplierReport ? [
                        [["Bookings", detail.summary.bookings], ["Completed bookings", detail.identity.completed_bookings], ["Cancelled bookings", detail.identity.cancelled_bookings ?? 0]],
                        [["Total booking value", money(detail.summary.booking_value)], ["Completed booking value", money(detail.identity.completed_value)], ["Cancelled booking value", money(detail.identity.cancelled_value ?? 0)]],
                        [["Customer payments", money(detail.summary.paid)], ["Customer balance", money(detail.summary.pending)]],
                        [["Supplier net earnings", money(detail.summary.partner_earnings)], ["Supplier net payable", money(detail.identity.supplier_payable)], ["Tourvaa revenue", money(detail.summary.tourvaa_revenue)]],
                      ] : customerReport ? [
                        [["Total bookings", detail.summary.bookings], ["Completed bookings", detail.identity.completed_bookings]],
                        [["Total booking value", money(detail.summary.booking_value)], ["Total paid", money(detail.summary.paid)]],
                        [["Outstanding payment", money(detail.summary.pending)], ["Overdue from customer", money(detail.identity.overdue)]],
                        [["Tourvaa revenue", money(detail.summary.tourvaa_revenue)]],
                      ] : [
                        [["Total bookings", detail.summary.bookings], ["Completed bookings", detail.identity.completed_bookings], ["Total booking value", money(detail.summary.booking_value)]],
                        [[audience === "agent" ? "Paid by agent" : "Paid by customer", money(detail.summary.paid)],
                         [audience === "agent" ? "Pending from agent" : "Pending from customer", money(detail.summary.pending)],
                         [audience === "agent" ? "Overdue from agent" : "Overdue from customer", money(detail.identity.overdue)]],
                        [["Commission %", detail.identity.commission_percentage == null ? "-" : `${detail.identity.commission_percentage}%`],
                         ["Commission earned", money(detail.summary.partner_earnings)], ["Outstanding payment", money(detail.identity.commission_overdue)]],
                        [["Tourvaa revenue", money(detail.summary.tourvaa_revenue)]],
                      ]).map((items, index) => (
                        <section key={detailCopy.flow[index]} className="bg-white p-5">
                          <h3 className="mb-4 font-bold">{detailCopy.flow[index]}</h3>
                          {items.map(([label, value]) => <div key={label} className="mb-3"><p className="text-xs text-dash-muted">{label}</p><strong>{value}</strong></div>)}
                        </section>
                      ))}
                    </div>

                  <div className="grid border-t border-dash-border-soft lg:grid-cols-2">
                    <div className="p-5 sm:p-6 lg:border-r lg:border-dash-border-soft">
                      <h3 className="text-sm font-black text-dash-text">Booking status</h3>
                      <div className="mt-4 space-y-3">{detail.status_breakdown.length === 0 ? <p className="text-sm text-dash-muted">No bookings in this period.</p> : detail.status_breakdown.map((item) => <div key={item.status} className="flex items-center justify-between"><span className="text-sm font-semibold capitalize text-dash-body">{readable(item.status)}</span><span className="rounded-md bg-dash-bg px-2.5 py-1 text-xs font-black text-dash-text">{item.count}</span></div>)}</div>
                    </div>
                    <div className="p-5 sm:p-6">
                      <h3 className="text-sm font-black text-dash-text">Recorded {audience} payment status</h3>
                      <p className="mt-1 text-xs text-dash-muted">Save a status and reference in the Payment column. This records reconciliation only. Payments and payout approvals stay unchanged.</p>
                      <div className="mt-4 space-y-3">{paymentBreakdown.length === 0 ? <p className="text-sm text-dash-muted">No payment activity in this period.</p> : paymentBreakdown.map((item) => <div key={item.status} className="flex items-center justify-between"><span className="text-sm font-semibold capitalize text-dash-body">{readable(item.status)}</span><span className="rounded-md bg-dash-bg px-2.5 py-1 text-xs font-black text-dash-text">{item.count}</span></div>)}</div>
                    </div>
                  </div>

                  <div className="border-t border-dash-border-soft">
                    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div><h3 className="font-black text-dash-text">Bookings included</h3><p className="text-xs text-dash-muted">{detailBookings.length} of {detail.bookings.length} bookings shown</p></div>
                      <div className="flex flex-col gap-2 sm:flex-row print:hidden"><label className="relative"><span className="sr-only">Search bookings</span><Search size={15} className="absolute left-3 top-3 text-dash-subtle" /><input value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)} placeholder="Booking, tour or customer" className="h-10 rounded-lg border border-dash-border bg-white pl-9 pr-3 text-sm outline-none focus:border-dash-brand" /></label><select value={bookingStatus} onChange={(event) => setBookingStatus(event.target.value)} className="h-10 rounded-lg border border-dash-border bg-white px-3 text-sm font-semibold text-dash-body"><option value="">{supplierReport ? "All payment statuses" : "All booking statuses"}</option>{detailBookingStatuses.map((status) => <option key={status} value={status}>{readable(status)}</option>)}</select></div>
                    </div>
                    {detailBookings.length === 0 ? <div className="border-t border-dash-border-soft px-5 py-10 text-center text-sm text-dash-muted">No bookings match the selected filters.</div> : <div className="overflow-x-auto border-t border-dash-border-soft"><table className="w-full min-w-[1260px] text-left text-sm"><thead className="bg-dash-bg text-xs text-dash-muted"><tr><th className="px-4 py-3">Booking</th><th className="px-4 py-3">{audience === "agent" ? "Tour" : "Tour & customer"}</th><th className="px-4 py-3">Travel</th><th className="px-4 py-3">Status</th>{!supplierReport && <th className="px-4 py-3">Payment</th>}<th className="px-4 py-3">Value</th><th className="px-4 py-3">{audience === "agent" ? "Deposit amount" : "Paid / pending"}</th><th className="px-4 py-3">{audience === "agent" ? "Pending amount" : customerReport ? "Overdue" : partnerEarningsLabel}</th>{partnerReport && <th className="px-4 py-3">Outstanding payment</th>}{supplierReport && <><th className="px-4 py-3">Deposit</th><th className="px-4 py-3">Supplier net payable</th><th className="px-4 py-3">Payment</th></>}<th className="px-4 py-3">Tourvaa revenue</th><th className="px-4 py-3 text-right print:hidden">Action</th></tr></thead><tbody className="divide-y divide-dash-border-soft">{detailBookings.map((booking) => {
                      const paymentCell = (
                        <ReportStatusControl money={money} key={booking.booking_id} booking={booking} audience={audience} party={partyId(detail.identity)}
                          editable={hasPermission("reports.admin")} onSaved={(record, depositChanged) => {
                            if (depositChanged) {
                              setRequest(current => current && { ...current });
                              return;
                            }
                            setDetail((previous) => previous && previous.identity === detail.identity ? {
                              ...previous, bookings: previous.bookings.map((item) => item.booking_id === booking.booking_id
                                ? { ...item, recorded_payment: record } : item),
                            } : previous);
                          }} />
                      );
                      return <tr key={booking.booking_id} className="hover:bg-dash-bg/50"><td className="px-4 py-4"><p className="font-black text-dash-text">{booking.booking_code}</p><p className="mt-1 text-xs text-dash-muted">{booking.booked_at ? new Date(booking.booked_at).toLocaleDateString() : "Date unavailable"}</p></td><td className="px-4 py-4"><p className="font-bold text-dash-text">{booking.tour_name || "Tour unavailable"}</p>{audience !== "agent" && <p className="mt-1 text-xs text-dash-muted">{booking.customer_name || "Customer unavailable"}</p>}</td><td className="px-4 py-4"><p className="font-semibold text-dash-body">{booking.travel_date ? new Date(booking.travel_date).toLocaleDateString() : "Not scheduled"}</p><p className="mt-1 text-xs text-dash-muted">{booking.travellers} traveller{booking.travellers === 1 ? "" : "s"}</p></td><td className="px-4 py-4"><StatusBadge value={booking.booking_status} /></td>{!supplierReport && paymentCell}{audience !== "agent" && <><td className="px-4 py-4 font-black text-dash-text">{money(booking.booking_value)}</td><td className="px-4 py-4"><p className="font-semibold text-emerald-700">{money(booking.paid)}</p><p className="mt-1 text-xs font-semibold text-amber-700">Pending {money(booking.pending)}</p>{partnerReport && <p className="mt-1 text-xs">Overdue {money(booking.overdue ?? 0)}</p>}</td><td className="px-4 py-4 font-bold text-dash-body">{money(customerReport ? booking.overdue ?? 0 : booking.partner_earnings)}{booking.commission_capped && <span className="block text-xs text-amber-800">Commission cap applied</span>}
                      </td></>}
                      {partnerReport && <td className="px-4 py-4 font-bold">{money(booking.commission_overdue ?? 0)}</td>}
                      {supplierReport && paymentCell}<td className="px-4 py-4 font-bold text-dash-body">{money(booking.tourvaa_revenue)}</td><td className="px-4 py-4 text-right print:hidden"><Link href={`/admin/bookings/${booking.booking_id}`} className="inline-flex h-9 items-center rounded-lg border border-dash-border px-3 text-xs font-black text-dash-brand hover:border-dash-brand">Open booking</Link></td></tr>;
                    })}</tbody></table></div>}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </ModuleWrapper>
  );
}
