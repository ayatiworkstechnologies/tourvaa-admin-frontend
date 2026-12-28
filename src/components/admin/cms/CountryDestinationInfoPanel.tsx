"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  LuBookOpen as BookOpen,
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuCloudRain as CloudRain,
  LuCompass as Compass,
  LuExternalLink as ExternalLink,
  LuInfo as Info,
  LuMapPin as MapPin,
  LuPlus as Plus,
  LuRefreshCw as RefreshCw,
  LuSave as Save,
  LuSparkles as Sparkles,
  LuSun as Sun,
  LuThermometer as Thermometer,
  LuTrash2 as Trash2,
  LuUndo2 as Undo2,
} from "react-icons/lu";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";
import api from "@/lib/api/client";
import { useToast } from "@/hooks/useToast";
import AdminAssetUpload from "@/components/operations/AdminAssetUpload";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { CountryDestinationInfo, CountryDestinationSectionKey, MonthlyWeather, PlaceToVisit, WhyVisitReason } from "@/lib/types/countryDestination";
import {
  CURATED_COUNTRY_INFOS,
  getFallbackCountryDestinationInfo,
} from "@/lib/data/countryDestinationDefaults";
import {
  fetchCmsCountryOptions,
  formatCmsCountryOption,
  type CmsCountryOption,
} from "@/lib/api/cmsCountries";
import { slugifyTourSegment } from "@/lib/utils/tourUrl";

type SubTabKey =
  | "hero"
  | "overview"
  | "why_visit"
  | "seasons"
  | "monsoon"
  | "temperature"
  | "places"
  | "travel_info"
  | "sections";

const PUBLIC_SECTIONS: { key: CountryDestinationSectionKey; label: string; description: string }[] = [
  { key: "hero", label: "Hero & Quick Facts Strip", description: "Top banner, title, introduction and 8-item quick facts strip" },
  { key: "places", label: "Places to Visit", description: "Iconic destination cards carousel and tour filtering" },
  { key: "why_visit", label: "Why Visit", description: "Core reason highlight cards with photos and badges" },
  { key: "overview", label: "Overview & Narrative", description: "Editorial narrative story paragraphs" },
  { key: "duration_guiding", label: "Duration and Guiding Styles", description: "Trip-length and guiding-style choices" },
  { key: "when_to_go", label: "When to Go & Climate", description: "Best time to visit, seasonal breakdown, monsoon guidance, and 12-month climate matrix" },
  { key: "travel_info", label: "Practical Travel Information", description: "Essential travel advice cards (Visas, currency, health, plugs)" },
  { key: "tours", label: "Tour Packages", description: "Live Tourvaa tours for this country" },
  { key: "external_experiences", label: "Partner Experiences (Viator)", description: "Configured external activities and day tours" },
  { key: "related_destinations", label: "Countries Worth Exploring", description: "Related destination cards" },
  { key: "destination_directory", label: "Destination Directory", description: "Destination links directory grid" },
  { key: "faq", label: "Frequently Asked Questions (FAQ)", description: "Destination FAQs accordion" },
];

interface CountryDestinationInfoPanelProps {
  selectedCountryName?: string;
  selectedCountrySlug?: string;
  countryOptions?: CmsCountryOption[];
  countriesLoading?: boolean;
  countriesError?: string;
  onCountryChange?: (countryName: string) => void;
  onSaved?: () => void;
}

export default function CountryDestinationInfoPanel({
  selectedCountryName: controlledCountryName,
  selectedCountrySlug: controlledCountrySlug,
  countryOptions: controlledCountryOptions,
  countriesLoading: controlledCountriesLoading,
  countriesError: controlledCountriesError,
  onCountryChange,
  onSaved,
}: CountryDestinationInfoPanelProps) {
  const toast = useToast();
  const [localCountryOptions, setLocalCountryOptions] = useState<CmsCountryOption[]>([]);
  const [localCountryName, setLocalCountryName] = useState("");
  const [localCountriesLoading, setLocalCountriesLoading] = useState(true);
  const [localCountriesError, setLocalCountriesError] = useState("");
  const [activeSubTab, setActiveSubTab] = useState<SubTabKey>("hero");
  const [loading, setLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploads, setUploads] = useState(0);
  function trackUpload(busy: boolean) {
    setUploads((count) => Math.max(0, count + (busy ? 1 : -1)));
  }
  const [info, setInfo] = useState<CountryDestinationInfo | null>(null);
  const chapterNavRef = useRef<HTMLDivElement>(null);
  const countryLoadRequestRef = useRef(0);
  const contentVersionRef = useRef(0);
  const usesControlledCountries = controlledCountryOptions !== undefined;
  const countryOptions = controlledCountryOptions ?? localCountryOptions;
  const countriesLoading = usesControlledCountries
    ? Boolean(controlledCountriesLoading)
    : localCountriesLoading;
  const countriesError = usesControlledCountries
    ? (controlledCountriesError || "")
    : localCountriesError;
  const selectedCountryName = controlledCountryName || localCountryName;
  const countryPickerOptions = useMemo(() => countryOptions.map((country) => ({
    value: country.name,
    label: formatCmsCountryOption(country),
  })), [countryOptions]);

  const selectCountry = (countryName: string) => {
    if (!controlledCountryName) setLocalCountryName(countryName);
    onCountryChange?.(countryName);
  };

  // Direct CMS section routes render this panel without the Country Pages
  // parent. They still use the same complete active + inactive catalogue.
  useEffect(() => {
    if (usesControlledCountries) return;

    let active = true;
    setLocalCountriesLoading(true);
    setLocalCountriesError("");
    fetchCmsCountryOptions()
      .then((items) => {
        if (!active) return;
        setLocalCountryOptions(items);
        setLocalCountryName((selected) => selected || items.find((item) => item.name.toLowerCase() === "india")?.name || items[0]?.name || "");
      })
      .catch(() => {
        if (!active) return;
        setLocalCountryOptions([]);
        setLocalCountriesError("Could not load the complete country list. Refresh the page and try again.");
      })
      .finally(() => {
        if (active) setLocalCountriesLoading(false);
      });

    return () => { active = false; };
  }, [usesControlledCountries]);

  const buildCountryTemplate = useCallback((countryName: string) => {
    const slug = controlledCountrySlug || slugifyTourSegment(countryName);
    const selectedCountry = countryOptions.find(
      (country) => country.name.toLowerCase() === countryName.toLowerCase(),
    );
    const template = CURATED_COUNTRY_INFOS[slug] || getFallbackCountryDestinationInfo(
      countryName,
      selectedCountry?.code || "XX",
      selectedCountry?.id || 999,
    );

    return {
      ...template,
      country_id: selectedCountry?.id || template.country_id,
      country_name: selectedCountry?.name || countryName,
      country_slug: slug,
      country_code: selectedCountry?.code || template.country_code || "XX",
    };
  }, [countryOptions, controlledCountrySlug]);

  // Fetch or initialize the country destination info.
  const loadCountryData = useCallback(async (countryName: string) => {
    if (!countryName) return;
    const requestId = ++countryLoadRequestRef.current;
    setLoadFailed(false);
    setLoading(true);
    setInfo(null);
    contentVersionRef.current = 0;
    const slug = controlledCountrySlug || slugifyTourSegment(countryName);

    try {
      const res = await api.get(`/cms/content-blocks/country_info_${slug}`);
      if (requestId !== countryLoadRequestRef.current) return;
      const blockData = res.data?.data?.data as Partial<CountryDestinationInfo> | undefined;
      contentVersionRef.current = Number(res.data?.data?.version ?? 0);

      if (blockData) {
        // Merge with defaults to ensure all fields exist
        const base = buildCountryTemplate(countryName);
        if (requestId !== countryLoadRequestRef.current) return;
        setInfo({
          ...base,
          ...blockData,
          country_id: base.country_id,
          country_name: base.country_name,
          country_slug: base.country_slug,
          country_code: base.country_code,
        });
      } else {
        // Load default curated or generated
        if (requestId !== countryLoadRequestRef.current) return;
        setInfo(buildCountryTemplate(countryName));
      }
    } catch (err) {
      if (requestId !== countryLoadRequestRef.current) return;
      if ((err as { response?: { status?: number } })?.response?.status === 404) {
        setInfo(buildCountryTemplate(countryName));
      } else {
        setLoadFailed(true);
      }
    } finally {
      if (requestId === countryLoadRequestRef.current) setLoading(false);
    }
  }, [buildCountryTemplate, controlledCountrySlug]);

  useEffect(() => {
    if (selectedCountryName) {
      void loadCountryData(selectedCountryName);
    }
    return () => {
      countryLoadRequestRef.current += 1;
    };
  }, [selectedCountryName, loadCountryData]);

  // Save handler
  const handleSave = async () => {
    if (!info || saving || uploads > 0) return;
    const requestId = countryLoadRequestRef.current;
    setSaving(true);
    const slug = info.country_slug || slugifyTourSegment(info.country_name);

    try {
      const payload = {
        ...info,
        updated_at: new Date().toISOString(),
      };
      const res = await api.put(`/cms/content-blocks/country_info_${slug}`, {
        data: payload,
        expected_version: contentVersionRef.current,
      });
      if (requestId !== countryLoadRequestRef.current) return;
      contentVersionRef.current = Number(res.data?.data?.version ?? contentVersionRef.current + 1);
      toast.success(`Destination Guide for ${info.country_name} published successfully!`);
      onSaved?.();
    } catch (err) {
      console.error("Save error:", err);
      toast.error(getApiErrorMessage(err) || "Could not save the destination guide. Refresh and try again.");
    } finally {
      setSaving(false);
    }
  };

  // Reset to curated defaults
  const handleResetToDefaults = () => {
    if (!info) return;
    setInfo(buildCountryTemplate(info.country_name));
    toast.info(`Reset to curated default template for ${info.country_name}. Click Save to persist.`);
  };

  if (countriesLoading) {
    return (
      <div className="rounded-xl border border-dash-border bg-white p-8 text-center">
        <RefreshCw className="mx-auto h-6 w-6 animate-spin text-dash-brand" />
        <p className="mt-2 text-sm font-semibold text-dash-muted">Loading countries...</p>
      </div>
    );
  }

  if (countriesError) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700">
        {countriesError}
      </div>
    );
  }

  if (!selectedCountryName || countryOptions.length === 0) {
    return (
      <div className="rounded-xl border border-dash-border bg-white p-5 text-sm font-semibold text-dash-muted">
        No countries are available to edit.
      </div>
    );
  }

  if (!info && loading) {
    return (
      <div className="rounded-xl border border-dash-border bg-white p-8 text-center">
        <RefreshCw className="mx-auto h-6 w-6 animate-spin text-dash-brand" />
        <p className="mt-2 text-sm font-semibold text-dash-muted">Loading country destination guide...</p>
      </div>
    );
  }

  if (loadFailed && selectedCountryName) return (
    <div role="alert" className="rounded-xl border border-dash-border bg-white p-6">
      Could not load the saved guide for {selectedCountryName}.
      <button type="button" className="ml-3 font-semibold text-dash-brand underline"
        onClick={() => void loadCountryData(selectedCountryName)}>Retry loading guide</button>
    </div>
  );
  if (!info) return null;

  const currentSlug = info.country_slug || slugifyTourSegment(info.country_name);
  const liveUrl = `/destinations/${currentSlug}`;

  return (
    <div className="space-y-5">
      {/* ── Top Header & Country Picker ── */}
      <section className="relative overflow-visible rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="rounded-t-2xl border-b border-slate-200 bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 px-5 py-3.5 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-200">
          <span className="inline-flex items-center gap-2"><Compass size={14} /> Country guide workspace</span>
        </div>
        <div className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-bold tracking-tight text-slate-950">
              Build the public destination guide
            </h3>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
              Edit one country at a time. Saving updates the same content used on the public destination page and refreshes the preview.
            </p>
          </div>

          {/* Action Toolbar */}
          <div className="flex shrink-0 flex-col items-stretch gap-2">
            <Link
              href={liveUrl}
              target="_blank"
              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
            >
              <span>Open public page</span>
              <ExternalLink size={13} />
            </Link>

            <button
              type="button"
              onClick={handleResetToDefaults}
              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 shadow-2xs transition hover:bg-amber-100 cursor-pointer"
              title="Reset fields to curated baseline"
            >
              <Undo2 size={13} />
              <span>Reset Defaults</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || uploads > 0}
              aria-label="Save country guide changes"
              className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploads > 0 ? "Uploading images..." : saving ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save size={14} />
                  <span>Save changes</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Country Selector Dropdown Strip */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
          <label htmlFor="country-guide-picker" className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Editing country
          </label>
          <SearchableSelect
            id="country-guide-picker"
            value={selectedCountryName}
            onChange={selectCountry}
            options={countryPickerOptions}
            placeholder="Select country"
            searchPlaceholder="Search any country or code"
            className="w-full max-w-xs"
          />
          <span className="text-xs text-slate-500 font-medium">
            Live route <code className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold">{liveUrl}</code>
          </span>
        </div>
        </div>
      </section>

      {/* ── Sub-Tabs Navigation for the 8 Pillars ── */}
      <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 shadow-2xs">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => chapterNavRef.current?.scrollBy({ left: -260, behavior: "smooth" })} aria-label="Show previous guide chapters" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-100">
            <ChevronLeft size={17} />
          </button>
          <div ref={chapterNavRef} aria-label="Destination guide chapters" className="scrollbar-none flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveSubTab("hero")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "hero"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <Compass size={14} />
            <span>1. Hero &amp; Quick Facts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("places")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "places"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <MapPin size={14} />
            <span>2. Places to Visit ({info.best_places_to_visit.places?.length || 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("why_visit")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "why_visit"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <Sparkles size={14} />
            <span>3. Why Visit ({info.why_visit.reasons?.length || 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("overview")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "overview"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <Info size={14} />
            <span>4. Overview &amp; Narrative</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("seasons")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "seasons"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <Sun size={14} />
            <span>5. Best Time &amp; Seasons</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("monsoon")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "monsoon"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <CloudRain size={14} />
            <span>6. Monsoon &amp; Rain</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("temperature")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "temperature"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <Thermometer size={14} />
            <span>7. 12-Month Climate</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("travel_info")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "travel_info"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <BookOpen size={14} />
            <span>8. Travel Information</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("sections")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === "sections"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-dash-bg/60 text-dash-text hover:bg-dash-bg"
            }`}
          >
            <span>9. Section Visibility</span>
          </button>
          </div>
          <button type="button" onClick={() => chapterNavRef.current?.scrollBy({ left: 260, behavior: "smooth" })} aria-label="Show next guide chapters" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-100">
            <ChevronRight size={17} />
          </button>
        </div>
      </section>

      {/* ── Sub-Tab Forms ── */}

      {/* TAB 1: HERO & QUICK FACTS */}
      {activeSubTab === "sections" && (
        <section className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="border-b border-slate-100 pb-4">
            <h4 className="text-base font-bold text-slate-900">Public page sections</h4>
            <p className="mt-1 text-sm text-slate-500">Choose which sections appear on this country&apos;s destination page. Changes are saved with the guide when you publish.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {PUBLIC_SECTIONS.map((section) => {
              const isVisible = info.section_visibility?.[section.key] !== false;
              return (
                <div key={section.key} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div>
                    <h5 className="text-sm font-bold text-slate-900">{section.label}</h5>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{section.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isVisible}
                    aria-label={`Show ${section.label}`}
                    onClick={() => setInfo({
                      ...info,
                      section_visibility: { ...info.section_visibility, [section.key]: !isVisible },
                    })}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition ${isVisible ? "bg-emerald-500" : "bg-slate-300"}`}
                  >
                    <span className={`mt-1 h-4 w-4 rounded-full bg-white shadow transition ${isVisible ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeSubTab === "hero" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <h4 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Panoramic Hero &amp; Quick Facts Snapshot
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Hero Title
              </label>
              <input
                type="text"
                value={info.hero_title}
                onChange={(e) => setInfo({ ...info, hero_title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Hero Tagline
              </label>
              <input
                type="text"
                value={info.tagline}
                onChange={(e) => setInfo({ ...info, tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Hero Subtitle / Summary
              </label>
              <textarea
                rows={3}
                value={info.hero_subtitle}
                onChange={(e) => setInfo({ ...info, hero_subtitle: e.target.value })}
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="sm:col-span-2">
              <AdminAssetUpload
                label="Panoramic Hero Banner Image"
                kind="image"
                onUploadingChange={trackUpload}
                value={info.hero_image}
                onChange={(val) => setInfo((current) => current && current.country_slug === info.country_slug
                  ? { ...current, hero_image: val } : current)}
              />
            </div>
          </div>

          <h5 className="text-sm font-bold text-slate-900 pt-4 border-t border-slate-100">
            Quick Facts Strip (Rendered at base of Hero)
          </h5>

          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Capital City
              </label>
              <input
                type="text"
                value={info.quick_facts.capital}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, capital: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Currency
              </label>
              <input
                type="text"
                value={info.quick_facts.currency}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, currency: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Official Languages
              </label>
              <input
                type="text"
                value={info.quick_facts.languages}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, languages: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Timezone
              </label>
              <input
                type="text"
                value={info.quick_facts.timezone}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, timezone: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ideal Trip Duration
              </label>
              <input
                type="text"
                value={info.quick_facts.ideal_duration}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, ideal_duration: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Electrical Plugs
              </label>
              <input
                type="text"
                value={info.quick_facts.plug_types}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, plug_types: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Dialing Code
              </label>
              <input
                type="text"
                value={info.quick_facts.dialing_code || ""}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, dialing_code: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Driving Side
              </label>
              <input
                type="text"
                value={info.quick_facts.driving_side || ""}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    quick_facts: { ...info.quick_facts, driving_side: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: OVERVIEW */}
      {activeSubTab === "overview" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <h4 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Destination Overview &amp; Narrative
          </h4>

          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Overview Narrative (Use double newlines for separate paragraphs)
            </label>
            <textarea
              rows={10}
              value={info.overview_narrative}
              onChange={(e) => setInfo({ ...info, overview_narrative: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white p-3.5 text-sm leading-relaxed text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              placeholder="Enter rich destination editorial introduction..."
            />
          </div>
        </section>
      )}

      {/* TAB 3: WHY VISIT */}
      {activeSubTab === "why_visit" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-base font-bold text-slate-900">
              Why Visit {info.country_name} (Core Reason Pillars)
            </h4>
            <button
              type="button"
              onClick={() => {
                const newReason: WhyVisitReason = {
                  id: String(Date.now()),
                  title: "New Highlight Reason",
                  description: "Describe why travelers should experience this.",
                  badge: "Feature",
                };
                setInfo({
                  ...info,
                  why_visit: {
                    ...info.why_visit,
                    reasons: [...(info.why_visit.reasons || []), newReason],
                  },
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
            >
              <Plus size={13} />
              <span>Add Reason</span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Section Title
              </label>
              <input
                type="text"
                value={info.why_visit.title}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    why_visit: { ...info.why_visit, title: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Section Subtitle
              </label>
              <input
                type="text"
                value={info.why_visit.subtitle}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    why_visit: { ...info.why_visit, subtitle: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          {/* List of reason cards */}
          <div className="space-y-4">
            {info.why_visit.reasons?.map((reason, idx) => (
              <div
                key={reason.id || idx}
                className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4 sm:p-5 relative space-y-3 shadow-2xs transition hover:border-slate-300"
              >
                <button
                  type="button"
                  onClick={() => {
                    const filtered = info.why_visit.reasons.filter((_, i) => i !== idx);
                    setInfo({
                      ...info,
                      why_visit: { ...info.why_visit, reasons: filtered },
                    });
                  }}
                  className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  title="Remove reason"
                >
                  <Trash2 size={16} />
                </button>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Card Title
                    </label>
                    <input
                      type="text"
                      value={reason.title}
                      onChange={(e) => {
                        const updated = [...info.why_visit.reasons];
                        updated[idx].title = e.target.value;
                        setInfo({
                          ...info,
                          why_visit: { ...info.why_visit, reasons: updated },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Badge Pill (e.g. UNESCO, Wildlife, Cuisine)
                    </label>
                    <input
                      type="text"
                      value={reason.badge || ""}
                      onChange={(e) => {
                        const updated = [...info.why_visit.reasons];
                        updated[idx].badge = e.target.value;
                        setInfo({
                          ...info,
                          why_visit: { ...info.why_visit, reasons: updated },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={reason.description}
                      onChange={(e) => {
                        const updated = [...info.why_visit.reasons];
                        updated[idx].description = e.target.value;
                        setInfo({
                          ...info,
                          why_visit: { ...info.why_visit, reasons: updated },
                        });
                      }}
                      className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: BEST TIME & SEASONS */}
      {activeSubTab === "seasons" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <h4 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Best Time to Visit (Peak, Shoulder &amp; Low Seasons)
          </h4>

          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Overall Season Summary
            </label>
            <textarea
              rows={3}
              value={info.best_time_to_visit.summary}
              onChange={(e) =>
                setInfo({
                  ...info,
                  best_time_to_visit: {
                    ...info.best_time_to_visit,
                    summary: e.target.value,
                  },
                })
              }
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
            {/* Peak Season */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3 shadow-2xs">
              <span className="font-bold text-xs uppercase tracking-wider text-emerald-800">
                Peak Season
              </span>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Months</label>
                <input
                  type="text"
                  value={info.best_time_to_visit.peak_season.months}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        peak_season: {
                          ...info.best_time_to_visit.peak_season,
                          months: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Weather Note</label>
                <input
                  type="text"
                  value={info.best_time_to_visit.peak_season.weather}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        peak_season: {
                          ...info.best_time_to_visit.peak_season,
                          weather: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Description</label>
                <textarea
                  rows={4}
                  value={info.best_time_to_visit.peak_season.description}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        peak_season: {
                          ...info.best_time_to_visit.peak_season,
                          description: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
            </div>

            {/* Shoulder Season */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3 shadow-2xs">
              <span className="font-bold text-xs uppercase tracking-wider text-amber-800">
                Shoulder Season
              </span>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Months</label>
                <input
                  type="text"
                  value={info.best_time_to_visit.shoulder_season.months}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        shoulder_season: {
                          ...info.best_time_to_visit.shoulder_season,
                          months: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Weather Note</label>
                <input
                  type="text"
                  value={info.best_time_to_visit.shoulder_season.weather}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        shoulder_season: {
                          ...info.best_time_to_visit.shoulder_season,
                          weather: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Description</label>
                <textarea
                  rows={4}
                  value={info.best_time_to_visit.shoulder_season.description}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        shoulder_season: {
                          ...info.best_time_to_visit.shoulder_season,
                          description: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
            </div>

            {/* Low Season */}
            <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 space-y-3 shadow-2xs">
              <span className="font-bold text-xs uppercase tracking-wider text-sky-800">
                Low / Off-Peak Season
              </span>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Months</label>
                <input
                  type="text"
                  value={info.best_time_to_visit.low_season.months}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        low_season: {
                          ...info.best_time_to_visit.low_season,
                          months: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Weather Note</label>
                <input
                  type="text"
                  value={info.best_time_to_visit.low_season.weather}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        low_season: {
                          ...info.best_time_to_visit.low_season,
                          weather: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Description</label>
                <textarea
                  rows={4}
                  value={info.best_time_to_visit.low_season.description}
                  onChange={(e) =>
                    setInfo({
                      ...info,
                      best_time_to_visit: {
                        ...info.best_time_to_visit,
                        low_season: {
                          ...info.best_time_to_visit.low_season,
                          description: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: MONSOON & RAIN */}
      {activeSubTab === "monsoon" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <h4 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Monsoon &amp; Season Information
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Monsoon Headline
              </label>
              <input
                type="text"
                value={info.monsoon_info.headline}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    monsoon_info: { ...info.monsoon_info, headline: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Rainfall Schedule (e.g. June to September)
              </label>
              <input
                type="text"
                value={info.monsoon_info.rainfall_schedule}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    monsoon_info: {
                      ...info.monsoon_info,
                      rainfall_schedule: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Monsoon Overview Narrative
              </label>
              <textarea
                rows={4}
                value={info.monsoon_info.monsoon_overview}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    monsoon_info: {
                      ...info.monsoon_info,
                      monsoon_overview: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Extreme Weather / Cyclone / Travel Safety Note (Optional)
              </label>
              <input
                type="text"
                value={info.monsoon_info.cyclone_or_extreme_note || ""}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    monsoon_info: {
                      ...info.monsoon_info,
                      cyclone_or_extreme_note: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>
        </section>
      )}

      {/* TAB 6: 12-MONTH CLIMATE MATRIX */}
      {activeSubTab === "temperature" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <h4 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Temperature &amp; 12-Month Climate Matrix
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Climate Headline
              </label>
              <input
                type="text"
                value={info.temperature_info.headline}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    temperature_info: {
                      ...info.temperature_info,
                      headline: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Climate Overview
              </label>
              <input
                type="text"
                value={info.temperature_info.climate_overview}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    temperature_info: {
                      ...info.temperature_info,
                      climate_overview: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
            <div className="overflow-x-auto [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[760px] text-left text-xs border-collapse">
                <thead className="bg-slate-50/90 border-b border-slate-200/90 text-slate-500 font-bold uppercase tracking-wider text-[11px] select-none">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Avg High (°C)</th>
                    <th className="px-4 py-3">Avg Low (°C)</th>
                    <th className="px-4 py-3">Rainy Days</th>
                    <th className="px-4 py-3">Rating Pill</th>
                    <th className="px-4 py-3">Monthly Highlight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
                  {info.temperature_info.monthly_weather?.map((m, idx) => (
                    <tr key={m.month} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-900">{m.full_month}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          value={m.avg_high_c}
                          onChange={(e) => {
                            const updated = [...info.temperature_info.monthly_weather];
                            const highC = Number(e.target.value);
                            updated[idx].avg_high_c = highC;
                            updated[idx].avg_high_f = Math.round((highC * 9) / 5 + 32);
                            setInfo({
                              ...info,
                              temperature_info: {
                                ...info.temperature_info,
                                monthly_weather: updated,
                              },
                            });
                          }}
                          className="w-18 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-bold text-xs shadow-2xs outline-none focus:border-slate-800"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          value={m.avg_low_c}
                          onChange={(e) => {
                            const updated = [...info.temperature_info.monthly_weather];
                            const lowC = Number(e.target.value);
                            updated[idx].avg_low_c = lowC;
                            updated[idx].avg_low_f = Math.round((lowC * 9) / 5 + 32);
                            setInfo({
                              ...info,
                              temperature_info: {
                                ...info.temperature_info,
                                monthly_weather: updated,
                              },
                            });
                          }}
                          className="w-18 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-bold text-xs shadow-2xs outline-none focus:border-slate-800"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          value={m.rainfall_days}
                          onChange={(e) => {
                            const updated = [...info.temperature_info.monthly_weather];
                            updated[idx].rainfall_days = Number(e.target.value);
                            setInfo({
                              ...info,
                              temperature_info: {
                                ...info.temperature_info,
                                monthly_weather: updated,
                              },
                            });
                          }}
                          className="w-18 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs shadow-2xs outline-none focus:border-slate-800"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={m.recommendation}
                          onChange={(e) => {
                            const updated = [...info.temperature_info.monthly_weather];
                            updated[idx].recommendation = e.target.value as MonthlyWeather["recommendation"];
                            setInfo({
                              ...info,
                              temperature_info: {
                                ...info.temperature_info,
                                monthly_weather: updated,
                              },
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs cursor-pointer outline-none focus:border-slate-800"
                        >
                          <option value="Peak">Peak</option>
                          <option value="Good">Good</option>
                          <option value="Shoulder">Shoulder</option>
                          <option value="Monsoon / Low">Monsoon / Low</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={m.highlight}
                          onChange={(e) => {
                            const updated = [...info.temperature_info.monthly_weather];
                            updated[idx].highlight = e.target.value;
                            setInfo({
                              ...info,
                              temperature_info: {
                                ...info.temperature_info,
                                monthly_weather: updated,
                              },
                            });
                          }}
                          className="w-full min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs shadow-2xs outline-none focus:border-slate-800"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 7: BEST PLACES TO VISIT */}
      {activeSubTab === "places" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-base font-bold text-slate-900">
              Best Places to Visit in {info.country_name}
            </h4>
            <button
              type="button"
              onClick={() => {
                const newPlace: PlaceToVisit = {
                  id: String(Date.now()),
                  name: "Iconic Destination Name",
                  tag: "Cultural Capital",
                  image:
                    "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop&q=80",
                  description: "Describe the wonder and sights of this location.",
                  highlights: ["Highlight 1", "Highlight 2"],
                  best_for: "Sightseeing",
                };
                setInfo({
                  ...info,
                  best_places_to_visit: {
                    ...info.best_places_to_visit,
                    places: [...(info.best_places_to_visit.places || []), newPlace],
                  },
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
            >
              <Plus size={13} />
              <span>Add Place</span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Section Headline (e.g. Iconic Places to Visit in {info.country_name})
              </label>
              <input
                type="text"
                value={info.best_places_to_visit.headline || ""}
                placeholder={`Iconic Places to Visit in ${info.country_name}`}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    best_places_to_visit: {
                      ...info.best_places_to_visit,
                      headline: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Section Subtitle
              </label>
              <input
                type="text"
                value={info.best_places_to_visit.subtitle || ""}
                placeholder="From grand royal palaces and timeless riverbanks to wildlife sanctuaries and coastal sanctuaries."
                onChange={(e) =>
                  setInfo({
                    ...info,
                    best_places_to_visit: {
                      ...info.best_places_to_visit,
                      subtitle: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          <div className="space-y-5">
            {info.best_places_to_visit.places?.map((place, idx) => (
              <div
                key={place.id || idx}
                className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4 sm:p-5 relative space-y-3.5 shadow-2xs transition hover:border-slate-300"
              >
                <button
                  type="button"
                  onClick={() => {
                    const filtered = info.best_places_to_visit.places.filter(
                      (_, i) => i !== idx
                    );
                    setInfo({
                      ...info,
                      best_places_to_visit: {
                        ...info.best_places_to_visit,
                        places: filtered,
                      },
                    });
                  }}
                  className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  title="Remove place"
                >
                  <Trash2 size={16} />
                </button>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Place Name
                    </label>
                    <input
                      type="text"
                      value={place.name}
                      onChange={(e) => {
                        const updated = [...info.best_places_to_visit.places];
                        updated[idx].name = e.target.value;
                        setInfo({
                          ...info,
                          best_places_to_visit: {
                            ...info.best_places_to_visit,
                            places: updated,
                          },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Region Tag
                    </label>
                    <input
                      type="text"
                      value={place.tag}
                      onChange={(e) => {
                        const updated = [...info.best_places_to_visit.places];
                        updated[idx].tag = e.target.value;
                        setInfo({
                          ...info,
                          best_places_to_visit: {
                            ...info.best_places_to_visit,
                            places: updated,
                          },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Best For Pill (e.g. Wildlife Safari, History, Romance)
                    </label>
                    <input
                      type="text"
                      value={place.best_for || ""}
                      onChange={(e) => {
                        const updated = [...info.best_places_to_visit.places];
                        updated[idx].best_for = e.target.value;
                        setInfo({
                          ...info,
                          best_places_to_visit: {
                            ...info.best_places_to_visit,
                            places: updated,
                          },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <AdminAssetUpload
                      label={`Photo of ${place.name}`}
                      kind="image"
                      onUploadingChange={trackUpload}
                      value={place.image}
                      onChange={(val) => {
                        setInfo((current) => {
                          if (!current || current.country_slug !== info.country_slug) return current;
                          const section = current.best_places_to_visit;
                          return {
                            ...current,
                            best_places_to_visit: {
                              ...section,
                              places: section.places.map((item) => item.id === place.id
                                ? { ...item, image: val } : item),
                            },
                          };
                        });
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={place.description}
                      onChange={(e) => {
                        const updated = [...info.best_places_to_visit.places];
                        updated[idx].description = e.target.value;
                        setInfo({
                          ...info,
                          best_places_to_visit: {
                            ...info.best_places_to_visit,
                            places: updated,
                          },
                        });
                      }}
                      className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Must-See Highlights (comma-separated, e.g. Taj Mahal, Agra Fort, Mehtab Bagh)
                    </label>
                    <input
                      type="text"
                      value={place.highlights?.join(", ") || ""}
                      onChange={(e) => {
                        const updated = [...info.best_places_to_visit.places];
                        updated[idx].highlights = e.target.value
                          .split(",")
                          .map((h) => h.trim())
                          .filter(Boolean);
                        setInfo({
                          ...info,
                          best_places_to_visit: {
                            ...info.best_places_to_visit,
                            places: updated,
                          },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 shadow-2xs outline-none focus:border-slate-800"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 8: TRAVEL INFORMATION */}
      {activeSubTab === "travel_info" && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-6">
          <h4 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Practical Travel Information &amp; Advice
          </h4>

          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Visas &amp; Passports Advice
              </label>
              <textarea
                rows={3}
                value={info.travel_info.visas_and_passports}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      visas_and_passports: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Money, Currency &amp; Tipping
              </label>
              <textarea
                rows={3}
                value={info.travel_info.money_and_tipping}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      money_and_tipping: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Health, Vaccines &amp; Water
              </label>
              <textarea
                rows={3}
                value={info.travel_info.health_and_vaccinations}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      health_and_vaccinations: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Local Customs, Culture &amp; Etiquette
              </label>
              <textarea
                rows={3}
                value={info.travel_info.local_customs_and_culture}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      local_customs_and_culture: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Getting Around &amp; Transport
              </label>
              <textarea
                rows={3}
                value={info.travel_info.getting_around_and_transport}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      getting_around_and_transport: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Packing Essentials &amp; Dress Code
              </label>
              <textarea
                rows={3}
                value={info.travel_info.packing_essentials}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      packing_essentials: e.target.value,
                    },
                  })
                }
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Emergency Numbers (Optional)
              </label>
              <input
                type="text"
                value={info.travel_info.emergency_numbers || ""}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    travel_info: {
                      ...info.travel_info,
                      emergency_numbers: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none transition focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
