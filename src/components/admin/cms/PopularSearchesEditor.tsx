"use client";

import { useEffect, useState } from "react";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api/client";
import { fetchCmsCountryOptions } from "@/lib/api/cmsCountries";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";

const endpoint = "/cms/content-blocks/popular_searches";
const tabs = {
  countries: "Top Countries to Visit",
  cities: "Top Cities to Visit",
  categories: "Top Attraction Categories",
} as const;
type Tab = keyof typeof tabs;
type Selections = Record<Tab, number[]>;
type Option = { value: string; label: string };
type City = { id: number; city_name: string; country_name: string };
type Category = { id: number; category_name: string };

async function loadMaster<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const { data } = await api.get(path, { params: { page, limit: 100 } });
    items.push(...data.items);
    if (page >= Number(data.total_pages || 1)) return items;
  }
}

export default function PopularSearchesEditor({ onChanged }: { onChanged: () => void }) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("countries");
  const [items, setItems] = useState<Selections>({ countries: [], cities: [], categories: [] });
  const [options, setOptions] = useState<Record<Tab, Option[]> | null>(null);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResult, setCityResult] = useState<{ query: string; options: Option[]; failed?: boolean } | null>(null);
  const [cityLabels, setCityLabels] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);
  const [selection, setSelection] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get(endpoint), fetchCmsCountryOptions(), loadMaster<Category>("/tour-categories"),
    ]).then(([response, countries, categories]) => {
      if (!active) return;
      const { data, version } = response.data.data;
      setItems({ countries: data.countries ?? [], cities: data.cities ?? [], categories: data.categories ?? [] });
      setVersion(version);
      setCityLabels(Object.fromEntries((data.entries?.cities ?? []).map(
        ({ id, name, country }: { id: number; name: string; country?: string }) => [String(id), [name, country].filter(Boolean).join(" — ")],
      )));
      setOptions({
        countries: countries.map(({ id, name }) => ({ value: String(id), label: name })),
        cities: [],
        categories: categories.map(({ id, category_name }) => ({ value: String(id), label: category_name })),
      });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const query = cityQuery.trim();
  useEffect(() => {
    if (tab !== "cities" || query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api.get("/cities", { params: { search: query, page: 1, limit: 40 }, signal: controller.signal, timeout: 10000 })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          setCityResult({ query, options: (data.items as City[]).map(({ id, city_name, country_name }) => ({
            value: String(id), label: [city_name, country_name].filter(Boolean).join(" — "),
          })) });
        })
        .catch(() => { if (!controller.signal.aborted) setCityResult({ query, options: [], failed: true }); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, tab]);

  const cityMatches = query.length >= 2 && cityResult?.query === query ? cityResult : null;
  const cityOptions = cityMatches?.options ?? [];
  const selected = items[tab];
  const update = (next: number[]) => setItems((current) => ({ ...current, [tab]: next }));
  const resetPicker = () => { setEditing(null); setSelection(""); setCityQuery(""); };
  const applySelection = () => {
    const id = Number(selection);
    if (!id || selected.some((item, index) => item === id && index !== editing)) return;
    update(editing === null ? [...selected, id] : selected.map((item, index) => index === editing ? id : item));
    resetPicker();
  };
  const move = (index: number, direction: number) => {
    const target = index + direction;
    if (target < 0 || target >= selected.length) return;
    const next = [...selected];
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
    resetPicker();
  };
  async function save() {
    setSaving(true);
    try {
      const { data } = await api.put(endpoint, { data: items, expected_version: version });
      setVersion(data.data.version);
      toast.success("Popular Searches published.");
      onChanged();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (!options) return <p role="status" className="p-5 text-sm text-dash-muted">{failed ? "Could not load Popular Searches. Refresh to retry." : "Loading Popular Searches…"}</p>;

  const pickerOptions = tab === "cities" ? cityOptions : options[tab];
  const selectedCityLabel = tab === "cities" ? cityLabels[selection] : undefined;
  const choices = selectedCityLabel && !pickerOptions.some(({ value }) => value === selection)
    ? [...pickerOptions, { value: selection, label: selectedCityLabel }]
    : pickerOptions;
  const button = "rounded-lg border border-dash-border px-3 py-2 text-sm font-semibold text-dash-text disabled:opacity-50";
  return (
    <section className="space-y-4 rounded-xl border border-dash-border bg-white p-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Popular Searches">
        {(Object.keys(tabs) as Tab[]).map((key) => (
          <button key={key} id={`popular-${key}-tab`} type="button" role="tab" aria-selected={tab === key} aria-controls="popular-searches-panel" disabled={saving}
            className={`${button} ${tab === key ? "bg-dash-bg" : ""}`} onClick={() => { setTab(key); resetPicker(); }}>
            {tabs[key]}
          </button>
        ))}
      </div>
      <div id="popular-searches-panel" role="tabpanel" aria-labelledby={`popular-${tab}-tab`} className="space-y-4">
        <h3 className="text-lg font-bold text-dash-text">{tabs[tab]}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <SearchableSelect key={tab} className="min-w-48 flex-1" value={selection} onChange={(value) => {
              setSelection(value);
              const city = cityOptions.find((option) => option.value === value);
              if (tab === "cities" && city) setCityLabels((labels) => ({ ...labels, [value]: city.label }));
            }} disabled={saving}
            onSearchChange={tab === "cities" ? setCityQuery : undefined}
            emptyMessage={tab !== "cities" ? undefined : query.length < 2 ? "Type at least 2 characters to search cities" : !cityMatches ? "Searching cities…" : cityMatches.failed ? "City search failed. Change the search to retry." : "No matching cities. Try a more specific name."}
            options={choices.filter(({ value }) => !selected.some((id, index) => String(id) === value && index !== editing))}
            placeholder="Select an item" ariaLabel={`Select an item for ${tabs[tab]}`} />
          <button type="button" className={button} disabled={!selection || saving} onClick={applySelection}>{editing === null ? "Add Item" : "Replace Item"}</button>
          {editing !== null && <button type="button" className={button} disabled={saving} onClick={resetPicker}>Cancel edit</button>}
        </div>
        {selected.length === 0 && <p className="text-sm text-dash-muted">No items selected.</p>}
        <ol className="space-y-2">
          {selected.map((id, index) => {
            const name = (tab === "cities" ? cityLabels[String(id)] : options[tab].find(({ value }) => value === String(id))?.label) ?? `Unavailable item (${id})`;
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dash-border p-3">
                <span className="text-sm font-semibold text-dash-text">{index + 1}. {name}</span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} aria-label={`Move ${name} up`} disabled={saving || index === 0} onClick={() => move(index, -1)}>Up</button>
                  <button type="button" className={button} aria-label={`Move ${name} down`} disabled={saving || index === selected.length - 1} onClick={() => move(index, 1)}>Down</button>
                  <button type="button" className={button} aria-label={`Edit ${name}`} disabled={saving} onClick={() => { setEditing(index); setSelection(""); }}>Edit</button>
                  <button type="button" className={button} aria-label={`Remove ${name}`} disabled={saving} onClick={() => { update(selected.filter((item) => item !== id)); resetPicker(); }}>Remove</button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <button type="button" className="rounded-lg bg-dash-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={saving} onClick={() => void save()}>
        {saving ? "Publishing…" : "Save & Publish"}
      </button>
    </section>
  );
}
