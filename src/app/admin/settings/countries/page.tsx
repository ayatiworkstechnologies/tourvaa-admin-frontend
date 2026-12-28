"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LuCoins as Coins, LuSquarePen as Edit, LuGlobe as Globe, LuMapPin as MapPin, LuPlus as Plus } from "react-icons/lu";
import ModuleWrapper from "@/components/common/ModuleWrapper";
import ActionModal from "@/components/operations/ActionModal";
import DataTable, { DataTableColumn } from "@/components/ui/DataTable";
import { useAuthContext } from "@/providers/AuthProvider";
import { useToast } from "@/hooks/useToast";
import { useConfirm } from "@/hooks/useConfirm";
import { invalidateGeoCountries, invalidateGeoStates, useGeoCountries, useGeoStates } from "@/hooks/useGeo";
import { invalidateCurrencyList } from "@/lib/utils/currency";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";
import api from "@/lib/api/client";

function singular(word: string): string {
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

type Row = Record<string, unknown>;

// generic crud tab
type Field = {
  name: string;
  label: string;
  type?: "text" | "select";
  options?: { label: string; value: string | number }[];
  required?: boolean;
};

type TabProps = {
  title: string;
  endpoint: string;
  fields: Field[];
  columns: DataTableColumn<Row>[];
  extraParams?: Record<string, string>;
  canCreate: boolean;
  canEdit: boolean;
  canDisableAll?: boolean;
  onFormChange?: (form: Record<string, string | number>) => void;
  preparePayload?: (form: Record<string, string | number>) => Record<string, string | number | null>;
};

function CrudTab({ title, endpoint, fields, columns, extraParams, canCreate, canEdit, canDisableAll, onFormChange, preparePayload }: TabProps) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [bulkSaving, setBulkSaving] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string | number>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(endpoint, { params: { page, limit: 20, search, ...(extraParams ?? {}) } });
      setRows(res.data?.items ?? res.data?.data ?? []);
      setTotal(res.data?.total ?? 0);
      setTotalPages(res.data?.total_pages ?? 1);
    } catch (e) {
      toast.error(getApiErrorMessage(e) || `Could not load ${title.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  }, [endpoint, extraParams, page, search, title, toast]);

  useEffect(() => { void load(); }, [load]);

  function openAdd() {
    const blank: Record<string, string | number> = {};
    fields.forEach((f) => { blank[f.name] = f.type === "select" ? (f.options?.[0]?.value ?? "") : ""; });
    setForm(blank);
    onFormChange?.(blank);
    setEditing(null);
    setOpen(true);
  }

  function openEdit(row: Row) {
    const vals: Record<string, string | number> = {};
    fields.forEach((f) => { vals[f.name] = (row[f.name] as string | number) ?? ""; });
    setForm(vals);
    onFormChange?.(vals);
    setEditing(row);
    setOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const payload = preparePayload ? preparePayload(form) : form;
      if (editing) {
        await api.put(`${endpoint}/${editing.id}`, payload);
        toast.success(`${singular(title)} updated`);
      } else {
        await api.post(endpoint, payload);
        toast.success(`${singular(title)} added`);
      }
      if (endpoint === "/countries") invalidateGeoCountries();
      if (endpoint === "/states") invalidateGeoStates(Number(form.country_id) || undefined);
      if (endpoint === "/currencies") invalidateCurrencyList();
      setOpen(false);
      await load();
    } catch (e) {
      toast.error(getApiErrorMessage(e) || "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(row: Row) {
    const next = row.status === "active" ? "inactive" : "active";
    setTogglingId(Number(row.id));
    try {
      await api.patch(`${endpoint}/${row.id}/status`, { status: next });
      if (endpoint === "/countries") invalidateGeoCountries();
      if (endpoint === "/states") invalidateGeoStates(Number(row.country_id) || undefined);
      if (endpoint === "/currencies") invalidateCurrencyList();
      toast.success(`${singular(title)} ${next === "active" ? "enabled" : "disabled"}`);
      await load();
    } catch {
      toast.error("Status update failed");
    } finally {
      setTogglingId(null);
    }
  }

  async function disableAllCountries() {
    const scope = search.trim() ? `all countries matching "${search.trim()}" across every page` : "all countries across every page";
    if (!(await confirm({ title: "Disable countries", message: `Disable ${scope}? Disabled countries are hidden from public country selections.`, confirmLabel: "Disable countries", danger: true }))) return;
    setBulkSaving(true);
    try {
      const response = await api.patch("/countries/bulk-disable", null, { params: { search: search.trim() } });
      invalidateGeoCountries();
      toast.success(`${response.data?.updated ?? 0} countries disabled`);
      setPage(1);
      await load();
    } catch (error) {
      toast.error(getApiErrorMessage(error) || "Could not disable countries");
    } finally {
      setBulkSaving(false);
    }
  }

  const allColumns: DataTableColumn<Row>[] = [
    {
      key: "no",
      header: "No",
      className: "w-20 font-bold text-dash-muted",
      render: (_row, index) => (page - 1) * 20 + index + 1,
    },
    ...columns,
    {
      key: "status" as keyof Row,
      header: "Status",
      render: (r) => {
        const active = r.status === "active";
        const busy = togglingId === Number(r.id);
        return (
        <button
          type="button"
          role="switch"
          aria-checked={active}
          title={canEdit ? `${active ? "Disable" : "Enable"} ${singular(title).toLowerCase()}` : "You do not have permission to change status"}
          onClick={() => toggleStatus(r)}
          disabled={!canEdit || busy}
          className="inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${active ? "bg-emerald-500" : "bg-slate-300"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${active ? "translate-x-5" : "translate-x-0.5"}`} />
          </span>
          <span className={`min-w-14 text-left text-xs font-bold ${active ? "text-emerald-700" : "text-slate-500"}`}>
            {busy ? "Saving…" : active ? "Active" : "Inactive"}
          </span>
        </button>
        );
      },
    },
    ...(canEdit ? [{
      key: "_actions" as keyof Row,
      header: "",
      render: (r: Row) => (
        <button type="button" title="Edit" onClick={() => openEdit(r)} className="rounded-lg p-1.5 text-dash-brand hover:bg-[#F3F8FC]">
          <Edit size={15} />
        </button>
      ),
    }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder={`Search ${title.toLowerCase()}…`}
          className="w-72 rounded-xl border border-dash-border bg-white px-3 py-2 text-sm outline-none focus:border-dash-brand"
        />
        <div className="flex flex-wrap items-center gap-2">
        {canDisableAll && (
          <button type="button" onClick={() => void disableAllCountries()} disabled={loading || bulkSaving || total === 0}
            className="rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">
            {bulkSaving ? "Disabling..." : search.trim() ? "Disable all matching countries" : "Disable all countries"}
          </button>
        )}
        {canCreate && (
          <button type="button" onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-xl bg-dash-brand px-4 py-2 text-sm font-bold text-white hover:bg-dash-brand-dark">
            <Plus size={15} /> Add {singular(title)}
          </button>
        )}
        </div>
      </div>

      <DataTable
        ariaLabel={title}
        columns={allColumns}
        rows={rows}
        loading={loading}
        emptyTitle={`No ${title.toLowerCase()} found.`}
        page={page}
        pageSize={20}
        total={total}
        totalPages={totalPages}
        onPageChange={setPage}
      />

      <ActionModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onConfirm={handleSave}
        title={editing ? `Edit ${singular(title)}` : `Add ${singular(title)}`}
        confirmLabel={saving ? "Saving…" : "Save"}
        isLoading={saving}
      >
        <div className="space-y-4">
          {fields.map((f) => (
            <div key={f.name} className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-dash-body">{f.label}</label>
              {f.type === "select" ? (
                <select
                  title={f.label}
                  required={f.required}
                  value={String(form[f.name] ?? "")}
                  onChange={(e) => {
                    const next = { ...form, [f.name]: e.target.value };
                    if (f.name === "country_id" && fields.some((field) => field.name === "state_id")) next.state_id = "";
                    setForm(next);
                    onFormChange?.(next);
                  }}
                  className="rounded-xl border border-dash-border px-3 py-2.5 text-sm outline-none focus:border-dash-brand"
                >
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  title={f.label}
                  required={f.required}
                  placeholder={f.label}
                  value={String(form[f.name] ?? "")}
                  onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                  className="rounded-xl border border-dash-border px-3 py-2.5 text-sm outline-none focus:border-dash-brand"
                />
              )}
            </div>
          ))}
        </div>
      </ActionModal>
      {dialog}
    </div>
  );
}

// countries tab
function CountriesTab({ canCreate, canEdit, canDisableAll }: { canCreate: boolean; canEdit: boolean; canDisableAll: boolean }) {
  return (
    <CrudTab
      title="Countries"
      endpoint="/countries"
      canCreate={canCreate}
      canEdit={canEdit}
      canDisableAll={canDisableAll}
      fields={[
        { name: "country_name", label: "Country name", required: true },
        { name: "country_code", label: "ISO-2 code", required: true },
        { name: "phone_code", label: "Phone code" },
        { name: "currency_code", label: "Currency code" },
        { name: "flag_emoji", label: "Flag emoji" },
      ]}
      columns={[
        { key: "flag_emoji", header: "Flag", className: "w-12 text-2xl text-center" },
        { key: "country_name", header: "Country" },
        { key: "country_code", header: "ISO-2" },
        { key: "phone_code", header: "Phone" },
        { key: "currency_code", header: "Currency" },
      ]}
    />
  );
}

// currencies tab
function CurrenciesTab({ canCreate, canEdit }: { canCreate: boolean; canEdit: boolean }) {
  return (
    <CrudTab
      title="Currencies"
      endpoint="/currencies"
      canCreate={canCreate}
      canEdit={canEdit}
      fields={[
        { name: "name", label: "Currency name" },
        { name: "code", label: "Currency code" },
        { name: "symbol", label: "Symbol" },
      ]}
      columns={[
        { key: "name", header: "Currency" },
        { key: "code", header: "Code" },
        { key: "symbol", header: "Symbol" },
      ]}
    />
  );
}

// states tab
function StatesTab({ canCreate, canEdit }: { canCreate: boolean; canEdit: boolean }) {
  const { countries } = useGeoCountries();
  const [countryFilter, setCountryFilter] = useState("");

  const countryOptions = countries.map((c) => ({ label: c.name, value: c.id }));
  const extraParams = useMemo<Record<string, string>>(() => {
    const params: Record<string, string> = {};
    if (countryFilter) params.country_id = countryFilter;
    return params;
  }, [countryFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <select
          title="Filter by country"
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="rounded-xl border border-dash-border bg-white px-3 py-2 text-sm outline-none focus:border-dash-brand"
        >
          <option value="">All Countries</option>
          {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <CrudTab
        title="States"
        endpoint="/states"
        canCreate={canCreate}
        canEdit={canEdit}
        extraParams={extraParams}
        fields={[
          { name: "country_id", label: "Country", type: "select", options: countryOptions },
          { name: "state_name", label: "State / Province name" },
          { name: "state_code", label: "State code" },
        ]}
        columns={[
          { key: "country_name", header: "Country" },
          { key: "state_name", header: "State / Province" },
          { key: "state_code", header: "Code" },
        ]}
      />
    </div>
  );
}

// cities tab
function CitiesTab({ canCreate, canEdit }: { canCreate: boolean; canEdit: boolean }) {
  const { countries } = useGeoCountries();
  const [countryFilter, setCountryFilter] = useState<number | null>(null);
  const [stateFilter, setStateFilter] = useState<number | null>(null);
  const [formCountryId, setFormCountryId] = useState<number | null>(null);
  const { states: filterStates } = useGeoStates(countryFilter);
  const { states: formStates, loading: formStatesLoading } = useGeoStates(formCountryId);

  const countryOptions = countries.map((c) => ({ label: c.name, value: c.id }));
  const stateOptions = formStates.map((s) => ({ label: s.name, value: s.id }));

  const extraParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (countryFilter) params.country_id = String(countryFilter);
    if (stateFilter) params.state_id = String(stateFilter);
    return params;
  }, [countryFilter, stateFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          title="Filter by country"
          value={countryFilter ?? ""}
          onChange={(e) => { setCountryFilter(e.target.value ? Number(e.target.value) : null); setStateFilter(null); }}
          className="rounded-xl border border-dash-border bg-white px-3 py-2 text-sm outline-none focus:border-dash-brand"
        >
          <option value="">All Countries</option>
          {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {countryFilter && (
          <select
            title="Filter by state"
            value={stateFilter ?? ""}
            onChange={(e) => setStateFilter(e.target.value ? Number(e.target.value) : null)}
            className="rounded-xl border border-dash-border bg-white px-3 py-2 text-sm outline-none focus:border-dash-brand"
          >
            <option value="">All States</option>
            {filterStates.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>
      <CrudTab
        title="Cities"
        endpoint="/cities"
        canCreate={canCreate}
        canEdit={canEdit}
        extraParams={extraParams}
        onFormChange={(nextForm) => setFormCountryId(Number(nextForm.country_id) || null)}
        preparePayload={(nextForm) => ({
          ...nextForm,
          country_id: Number(nextForm.country_id),
          state_id: nextForm.state_id ? Number(nextForm.state_id) : null,
        })}
        fields={[
          { name: "country_id", label: "Country", type: "select", options: countryOptions, required: true },
          { name: "state_id", label: "State / Province", type: "select", options: [{ label: formStatesLoading ? "Loading states..." : "- None -", value: "" }, ...stateOptions] },
          { name: "city_name", label: "City name", required: true },
        ]}
        columns={[
          { key: "country_name", header: "Country" },
          { key: "state_name", header: "State" },
          { key: "city_name", header: "City" },
        ]}
      />
    </div>
  );
}

// main page
type Tab = "countries" | "states" | "cities" | "currencies";

const TABS: { key: Tab; label: string; icon: typeof Globe }[] = [
  { key: "countries", label: "Currencies", icon: Globe },
  { key: "states", label: "States", icon: MapPin },
  { key: "cities", label: "Cities", icon: MapPin },
  { key: "currencies", label: "Countries", icon: Coins },
];

function CountriesPageContent() {
  const { hasPermission } = useAuthContext();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as Tab) || "countries";
  const [activeTab, setActiveTab] = useState<Tab>(
    TABS.some((t) => t.key === initialTab) ? initialTab : "countries"
  );

  const canCreateCountries = hasPermission("countries.create");
  const canEditCountries = hasPermission("countries.edit");
  const canDisableCountries = hasPermission("countries.disable") || canEditCountries;
  const canCreateCities = hasPermission("cities.create");
  const canEditCities = hasPermission("cities.edit");
  const canViewCurrencies = hasPermission("currencies.view");
  const canCreateCurrencies = hasPermission("currencies.create");
  const canEditCurrencies = hasPermission("currencies.edit");

  const visibleTabs = TABS.filter((t) => t.key !== "currencies" || canViewCurrencies);

  return (
    <ModuleWrapper title="Countries, States, Cities & Currencies" requiredPermission="countries.view">
      <div className="space-y-6">
        {/* Tab bar */}
        <div className="flex gap-1 rounded-xl border border-dash-border bg-dash-bg-muted p-1">
          {visibleTabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold transition ${
                activeTab === key
                  ? "bg-white text-dash-text shadow-sm"
                  : "text-dash-muted hover:text-dash-body"
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>

        {activeTab === "countries" && <p className="mb-3 text-sm text-dash-muted">New countries are searchable immediately. Enable a country here to add it to the website currency menu when its currency is also enabled.</p>}
        {activeTab === "currencies" && <p className="mb-3 text-sm text-dash-muted">These switches control currency codes in the website menu. Disabling a code hides all menu entries using it.</p>}
        {activeTab === "countries" && <CountriesTab canCreate={canCreateCountries} canEdit={canEditCountries} canDisableAll={canDisableCountries} />}
        {activeTab === "states" && <StatesTab canCreate={canCreateCountries} canEdit={canEditCountries} />}
        {activeTab === "cities" && <CitiesTab canCreate={canCreateCities} canEdit={canEditCities} />}
        {activeTab === "currencies" && canViewCurrencies && <CurrenciesTab canCreate={canCreateCurrencies} canEdit={canEditCurrencies} />}
      </div>
    </ModuleWrapper>
  );
}

export default function CountriesPage() {
  return (
    <Suspense fallback={<ModuleWrapper title="Countries, States, Cities & Currencies" requiredPermission="countries.view"><div /></ModuleWrapper>}>
      <CountriesPageContent />
    </Suspense>
  );
}
