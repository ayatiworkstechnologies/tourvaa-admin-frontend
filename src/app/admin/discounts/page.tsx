"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LuPercent as Percent, LuHistory as History, LuPencil as Pencil, LuPlus as Plus, LuSave as Save, LuTag as Tag, LuTrash2 as Trash2, LuX as X } from "react-icons/lu";

import ModuleWrapper from "@/components/common/ModuleWrapper";
import Loader from "@/components/ui/Loader";
import DatePicker from "@/components/ui/DatePicker";
import TourPicker from "@/components/tours/TourPicker";
import { listCms } from "@/lib/api/services/cmsService";
import { useGeoCountries } from "@/hooks/useGeo";
import { useToast } from "@/hooks/useToast";
import { useConfirm } from "@/hooks/useConfirm";
import { useAuthContext } from "@/providers/AuthProvider";
import { useCurrency } from "@/hooks/useCurrency";
import {
  createGlobalDiscount,
  updateGlobalDiscount,
  deactivateGlobalDiscount,
  GlobalDiscount,
  GlobalDiscountHistoryEntry,
  GlobalDiscountUsage,
  getGlobalDiscountHistory,
  getGlobalDiscountUsage,
  listAllDiscounts,
} from "@/lib/api/services/discountService";

type CategoryOption = { id: number; label: string };

const SCOPES: { value: GlobalDiscount["discount_scope"]; label: string }[] = [
  { value: "all_tours", label: "All Tours" },
  { value: "category", label: "Category" },
  { value: "country", label: "Country" },
  { value: "tour", label: "Specific Tour" },
];

const empty = (): GlobalDiscount => ({
  discount_name: "",
  discount_code: null,
  assigned_customer_id: null,
  discount_type: "percentage",
  discount_value: 10,
  discount_scope: "all_tours",
  tour_id: null,
  category_id: null,
  country_id: null,
  start_date: null,
  end_date: null,
  usage_limit: null,
  minimum_booking_amount: 0,
  status: "active",
});

const inputClass =
  "w-full rounded-xl border border-dash-border px-4 py-2.5 text-sm outline-none transition focus:border-dash-brand focus:ring-4 focus:ring-dash-brand/10";

function scopeLabel(discount: GlobalDiscount) {
  switch (discount.discount_scope) {
    case "all_tours":
      return "All Tours";
    case "category":
      return discount.category_name || "Category";
    case "country":
      return discount.country_name || "Country";
    case "tour":
      return discount.tour_title || "Specific Tour";
    default:
      return discount.discount_scope;
  }
}

export default function DiscountsPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { countries } = useGeoCountries();
  const { hasPermission } = useAuthContext();
  const { format: money } = useCurrency();
  const canEdit = hasPermission("tours.edit");
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [items, setItems] = useState<GlobalDiscount[]>([]);
  const [scopeFilter, setScopeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<GlobalDiscount | null>(null);
  const [applicationMode, setApplicationMode] = useState<"automatic" | "code">("automatic");
  const [saving, setSaving] = useState(false);
  const [historyFor, setHistoryFor] = useState<GlobalDiscount | null>(null);
  const [history, setHistory] = useState<GlobalDiscountHistoryEntry[]>([]);
  const [usage, setUsage] = useState<GlobalDiscountUsage | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listAllDiscounts({ scope: scopeFilter }));
    } catch {
      toast.error("Failed to load discounts.");
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    listCms("/tour-categories", { limit: 200 })
      .then((response) =>
        setCategories(
          (response.items ?? []).map((category) => ({
            id: category.id as number,
            label: String(category.category_name),
          }))
        )
      )
      .catch(() => setCategories([]));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.discount_value < 0 || (editing.discount_type === "percentage" && editing.discount_value > 100)) {
      toast.error("A percentage discount must be between 0 and 100.");
      return;
    }
    if (applicationMode === "code" && !editing.discount_code?.trim()) {
      toast.error("Enter the promo code customers must use.");
      return;
    }
    if (editing.start_date && editing.end_date && new Date(editing.end_date) <= new Date(editing.start_date)) {
      toast.error("Discount end time must be after its start time.");
      return;
    }
    const payload = {
      ...editing,
      discount_code: applicationMode === "automatic" ? null : editing.discount_code?.trim().toUpperCase(),
    };
    setSaving(true);
    try {
      if (editing.id) {
        const updated = await updateGlobalDiscount(editing.id, payload);
        setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
        toast.success("Discount updated.");
      } else {
        const created = await createGlobalDiscount(payload);
        setItems((prev) => [created, ...prev]);
        toast.success("Discount created.");
      }
      setEditing(null);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Failed to save.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (item: GlobalDiscount) => {
    if (!item.id) return;
    const ok = await confirm({
      title: "Deactivate discount",
      message: `Deactivate "${item.discount_name}"? It will stop applying to new bookings, but its history is kept.`,
      confirmLabel: "Deactivate",
      danger: true,
    });
    if (!ok) return;
    try {
      const updated = await deactivateGlobalDiscount(item.id);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      toast.success("Discount deactivated.");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Failed to deactivate.";
      toast.error(msg);
    }
  };

  const openHistory = async (item: GlobalDiscount) => {
    setHistoryFor(item);
    setHistoryLoading(true);
    try {
      const [historyRows, usageRows] = await Promise.all([
        getGlobalDiscountHistory(item.id!),
        getGlobalDiscountUsage(item.id!),
      ]);
      setHistory(historyRows);
      setUsage(usageRows);
    } catch {
      toast.error("Failed to load discount history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  const scopeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) counts[item.discount_scope] = (counts[item.discount_scope] ?? 0) + 1;
    return counts;
  }, [items]);

  return (
    <ModuleWrapper title="Discounts" requiredPermission="tours.view">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[28px] font-black tracking-tight text-dash-text">Discounts</h2>
            <p className="mt-1 text-sm font-medium text-dash-muted">
              Manage promo codes scoped to a specific tour, a category, a country, or all tours at once.
            </p>
          </div>
          {canEdit && (
          <button
            type="button"
            onClick={() => { setApplicationMode("automatic"); setEditing(empty()); }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-dash-brand px-5 py-3 text-sm font-bold text-white shadow-[0_4px_12px_rgb(67,169,246,0.25)] transition-all hover:-translate-y-0.5 hover:bg-dash-brand-hover sm:w-auto"
          >
            <Plus size={18} strokeWidth={2.5} />
            Add Discount
          </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-dash-border bg-white p-1.5">
          <button
            type="button"
            onClick={() => setScopeFilter("")}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              scopeFilter === "" ? "bg-dash-brand text-white shadow-sm" : "text-dash-body hover:bg-[#F2F4F7]"
            }`}
          >
            All ({items.length})
          </button>
          {SCOPES.map((scope) => (
            <button
              key={scope.value}
              type="button"
              onClick={() => setScopeFilter(scope.value)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                scopeFilter === scope.value ? "bg-dash-brand text-white shadow-sm" : "text-dash-body hover:bg-[#F2F4F7]"
              }`}
            >
              {scope.label} ({scopeCounts[scope.value] ?? 0})
            </button>
          ))}
        </div>

        {loading ? (
          <Loader label="Loading discounts..." />
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-dash-border p-10 text-center text-sm text-dash-subtle">
            No discounts found for this filter.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <div key={item.id} className="rounded-2xl border border-dash-border-soft bg-white p-5 shadow-[0_1px_4px_0_rgb(0,0,0,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-dash-text">{item.discount_name}</p>
                      {item.status === "inactive" && (
                        <span className="rounded-full bg-[#FBEAEA] px-2 py-0.5 text-[10px] font-bold uppercase text-red-600">Inactive</span>
                      )}
                    </div>
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#F0F3F8] px-2.5 py-0.5 text-xs font-bold text-dash-muted">
                      <Tag size={11} /> {scopeLabel(item)}
                    </span>
                    <span className="ml-1.5 mt-1.5 inline-block rounded-full bg-[#EEF8FF] px-2.5 py-0.5 text-xs font-bold text-dash-brand">
                      {item.discount_code ? `Code: ${item.discount_code}` : "Automatic"}
                    </span>
                    <p className="mt-1.5 flex items-center gap-1 text-sm font-semibold text-dash-body">
                      <Percent size={13} className="text-dash-subtle" />
                      {item.discount_value}
                      {item.discount_type === "percentage" ? "%" : ""} off
                      {item.minimum_booking_amount > 0 ? ` - min. ${item.minimum_booking_amount}` : ""}
                    </p>
                    {(item.start_date || item.end_date) && (
                      <p className="text-xs text-dash-subtle">
                        {item.start_date?.slice(0, 10)} → {item.end_date?.slice(0, 10)}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-dash-subtle">
                      Used: {item.used_count ?? 0}
                      {item.usage_limit ? ` / ${item.usage_limit}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => void openHistory(item)} title="History" className="rounded-lg border border-dash-border p-1.5 hover:bg-[#F2F4F7]">
                      <History size={13} />
                    </button>
                    {canEdit && (
                      <button type="button" onClick={() => { setApplicationMode(item.discount_code ? "code" : "automatic"); setEditing({ ...item }); }} title="Edit" className="inline-flex items-center gap-1 rounded-lg bg-dash-brand px-2.5 py-1.5 text-xs font-bold text-white hover:bg-dash-brand-hover">
                        <Pencil size={13} /> Edit
                      </button>
                    )}
                    {canEdit && item.status !== "inactive" && (
                      <button type="button" onClick={() => deactivate(item)} title="Delete" className="rounded-lg border border-[#FFCDD2] p-1.5 text-red-500 hover:bg-[#FFF0F0]">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
            <form
              onSubmit={save}
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-xl font-bold text-dash-text">{editing.id ? "Edit Discount" : "New Discount"}</h3>
                <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-2 text-dash-muted hover:bg-dash-bg">
                  <X size={18} />
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="md:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Discount name *</span>
                  <input
                    value={editing.discount_name}
                    onChange={(e) => setEditing((p) => (p ? { ...p, discount_name: e.target.value } : p))}
                    className={inputClass}
                  />
                </label>

                <label className="md:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Scope *</span>
                  <select
                    value={editing.discount_scope}
                    onChange={(e) =>
                      setEditing((p) =>
                        p
                          ? {
                              ...p,
                              discount_scope: e.target.value as GlobalDiscount["discount_scope"],
                              tour_id: null,
                              category_id: null,
                              country_id: null,
                            }
                          : p
                      )
                    }
                    className={inputClass}
                  >
                    {SCOPES.map((scope) => (
                      <option key={scope.value} value={scope.value}>
                        {scope.label}
                      </option>
                    ))}
                  </select>
                </label>

                {editing.discount_scope === "tour" && (
                  <label className="md:col-span-2">
                    <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Tour *</span>
                    <TourPicker value={editing.tour_id ?? null} onChange={(id) => setEditing((p) => (p ? { ...p, tour_id: id } : p))} />
                  </label>
                )}

                {editing.discount_scope === "category" && (
                  <label className="md:col-span-2">
                    <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Category *</span>
                    <select
                      value={editing.category_id ?? ""}
                      onChange={(e) => setEditing((p) => (p ? { ...p, category_id: e.target.value ? Number(e.target.value) : null } : p))}
                      className={inputClass}
                    >
                      <option value="">- Select -</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {editing.discount_scope === "country" && (
                  <label className="md:col-span-2">
                    <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Country *</span>
                    <select
                      value={editing.country_id ?? ""}
                      onChange={(e) => setEditing((p) => (p ? { ...p, country_id: e.target.value ? Number(e.target.value) : null } : p))}
                      className={inputClass}
                    >
                      <option value="">- Select -</option>
                      {countries.map((country) => (
                        <option key={country.id} value={country.id}>
                          {country.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="md:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Application mode</span>
                  <select value={applicationMode} onChange={(event) => { const mode = event.target.value as "automatic" | "code"; setApplicationMode(mode); if (mode === "automatic") setEditing((p) => p ? { ...p, discount_code: null, assigned_customer_id: null } : p); }} className={inputClass}>
                    <option value="automatic">Automatic - applied in eligible carts</option>
                    <option value="code">Promo code - customer must enter a code</option>
                  </select>
                </label>
                {applicationMode === "code" && (
                  <label>
                    <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Promo code *</span>
                    <input value={editing.discount_code ?? ""}
                      onChange={(e) => setEditing((p) => (p ? { ...p, discount_code: e.target.value.toUpperCase() } : p))}
                      placeholder="SUMMER25" className={inputClass} />
                  </label>
                )}
                {applicationMode === "code" && (
                  <label>
                    <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Assigned customer ID</span>
                    <input type="number" min={1} value={editing.assigned_customer_id ?? ""}
                      onChange={(event) => setEditing((previous) => previous ? { ...previous, assigned_customer_id: event.target.value ? Number(event.target.value) : null } : previous)}
                      placeholder="Optional" className={inputClass} />
                    <span className="mt-1 block text-xs text-dash-subtle">Set an active customer ID to restrict this code to that account. The API verifies the account.</span>
                  </label>
                )}
                {applicationMode === "code" && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-dash-border bg-dash-bg px-4 py-3 text-sm md:col-span-2">
                    <input type="checkbox" checked={editing.show_on_website ?? true}
                      onChange={(e) => setEditing((p) => (p ? { ...p, show_on_website: e.target.checked } : p))}
                      className="mt-0.5 h-4 w-4" />
                    <span>
                      <span className="block font-semibold text-dash-text">Show this code on the website</span>
                      <span className="block text-xs text-dash-subtle">Listed under &quot;Available offers&quot; at checkout for one-click apply. Untick for a private code that only works when typed.</span>
                    </span>
                  </label>
                )}
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Type</span>
                  <select
                    value={editing.discount_type}
                    onChange={(e) => setEditing((p) => (p ? { ...p, discount_type: e.target.value as "percentage" | "fixed" } : p))}
                    className={inputClass}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed amount</option>
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Value</span>
                  <input
                    type="number"
                    min={0}
                    max={editing.discount_type === "percentage" ? 100 : undefined}
                    value={editing.discount_value}
                    onChange={(e) => setEditing((p) => (p ? { ...p, discount_value: Number(e.target.value) } : p))}
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Min. booking amount</span>
                  <input
                    type="number"
                    value={editing.minimum_booking_amount}
                    onChange={(e) => setEditing((p) => (p ? { ...p, minimum_booking_amount: Number(e.target.value) } : p))}
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Usage limit</span>
                  <input
                    type="number"
                    value={editing.usage_limit ?? ""}
                    onChange={(e) => setEditing((p) => (p ? { ...p, usage_limit: e.target.value ? Number(e.target.value) : null } : p))}
                    placeholder="Unlimited"
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Starts at</span>
                  <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
                    <DatePicker value={editing.start_date?.slice(0, 10) ?? ""} maxDate={editing.end_date?.slice(0, 10)}
                      onChange={(date) => setEditing((previous) => previous ? { ...previous, start_date: date ? `${date}T${previous.start_date?.slice(11, 16) || "00:00"}` : null } : previous)} />
                    <input aria-label="Start time" type="time" value={editing.start_date?.slice(11, 16) || "00:00"}
                      onChange={(event) => setEditing((previous) => previous?.start_date ? { ...previous, start_date: `${previous.start_date.slice(0, 10)}T${event.target.value}` } : previous)} className={inputClass} />
                  </div>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Ends at</span>
                  <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
                    <DatePicker value={editing.end_date?.slice(0, 10) ?? ""} minDate={editing.start_date?.slice(0, 10)}
                      onChange={(date) => setEditing((previous) => previous ? { ...previous, end_date: date ? `${date}T${previous.end_date?.slice(11, 16) || "23:59"}` : null } : previous)} />
                    <input aria-label="End time" type="time" value={editing.end_date?.slice(11, 16) || "23:59"}
                      onChange={(event) => setEditing((previous) => previous?.end_date ? { ...previous, end_date: `${previous.end_date.slice(0, 10)}T${event.target.value}` } : previous)} className={inputClass} />
                  </div>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-bold uppercase text-dash-subtle">Status</span>
                  <select value={editing.status} onChange={(e) => setEditing((p) => (p ? { ...p, status: e.target.value } : p))} className={inputClass}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-dash-border px-4 py-2 text-sm font-semibold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-dash-brand px-5 py-2 text-sm font-bold text-white disabled:opacity-60"
                >
                  <Save size={14} /> {saving ? "Saving..." : editing.id ? "Save Changes" : "Save Discount"}
                </button>
              </div>
            </form>
          </div>
        )}

        {historyFor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
            <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-bold text-dash-text"><History size={16} /> Discount history -- {historyFor.discount_name}</h3>
                <button type="button" aria-label="Close" onClick={() => { setHistoryFor(null); setUsage(null); }}><X size={18} /></button>
              </div>
              <div className="mt-4 max-h-[60vh] overflow-y-auto">
                {historyLoading ? (
                  <Loader label="Loading history..." />
                ) : (
                  <div className="space-y-3">
                    <section>
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-black text-dash-text">Usage ({usage?.used_count ?? historyFor.used_count ?? 0})</h4>
                        {usage && <span className="text-xs text-dash-subtle">{usage.tracked_count} booking{usage.tracked_count === 1 ? "" : "s"} tracked</span>}
                      </div>
                      {usage?.unattributed_historical_count ? (
                        <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                          {usage.unattributed_historical_count} earlier use{usage.unattributed_historical_count === 1 ? "" : "s"} cannot be linked to a booking because tracking began after those redemptions.
                        </p>
                      ) : null}
                      {!usage?.items.length ? (
                        <p className="text-sm text-dash-subtle">No individually tracked bookings yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {usage.items.map((entry) => (
                            <div key={entry.id} className="rounded-xl border border-dash-border p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-dash-text">{entry.booking_code || `Booking #${entry.booking_id}`}</span>
                                <span className="text-sm font-bold text-emerald-700">{money(entry.discount_amount, entry.currency || "USD")} saved</span>
                              </div>
                              <p className="mt-1 text-xs text-dash-subtle">
                                {entry.booking_source === "agent" && entry.agent_name ? `Agent: ${entry.agent_name}` : "Customer booking"}
                                {entry.customer_name ? ` - Traveller: ${entry.customer_name}` : ""}
                                {entry.applied_at ? ` - ${entry.applied_at.slice(0, 10)}` : ""}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                    <section className="border-t border-dash-border pt-4">
                      <h4 className="mb-2 text-sm font-black text-dash-text">Change log</h4>
                      {history.length === 0 ? <p className="text-sm text-dash-subtle">No configuration changes yet.</p> : history.map((v) => (
                        <div key={v.id} className="mb-3 rounded-xl border border-dash-border p-4">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center rounded-full bg-dash-bg px-2.5 py-1 text-xs font-black text-dash-body">v{v.version_number} -- {v.change_type.replace(/_/g, " ")}</span>
                            <span className="text-xs text-dash-subtle">{v.created_at?.slice(0, 10)}{v.changed_by_name ? ` by ${v.changed_by_name}` : ""}</span>
                          </div>
                          <p className="mt-2 text-sm text-dash-body">
                            {v.discount_value}{v.discount_type === "percentage" ? "%" : ""} off
                            {v.end_date ? ` -- valid until ${v.end_date.slice(0, 10)}` : ""}
                          </p>
                          {v.reason && <p className="mt-1 text-xs text-dash-subtle">&quot;{v.reason}&quot;</p>}
                        </div>
                      ))}
                    </section>
                      </div>
                )}
              </div>
            </div>
          </div>
        )}
        {dialog}
      </div>
    </ModuleWrapper>
  );
}
