"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import api from "@/lib/api/client";
import { currencySymbol, formatCurrency, formatCurrencyCompact } from "@/lib/utils/currency";

type CurrencyState = {
  code: string;
  baseCode: string;
  rates: Record<string, number>;
  loading: boolean;
  isStale: boolean;
  rateDate?: string;
  /** True when the admin has set a site-wide currency (Settings → Booking
   * Defaults → Currency) - every visitor sees that currency and cannot
   * switch, rather than the old per-browser locale-detected preference. */
  forced: boolean;
  /** ISO2 country code (e.g. "IN") the visitor is browsing as - IP-detected
   * by default (see loadCurrency below), manually override-able via
   * setCountry, and persisted the same way as the display currency. This is
   * a browsing preference. Customer checkout explicitly sends the selected
   * display currency so the booking can lock it for gateway payment. */
  countryCode: string;
  /** Why the current country was selected. This never contains an IP address. */
  countrySource: "cdn" | "ip" | "locale" | "saved" | "manual" | "unknown";
};

const STORAGE_KEY = "tourvaa_display_currency";
const COUNTRY_STORAGE_KEY = "tourvaa_display_country";
// Keep country/currency selection coherent during a partial or stale rates
// response. The backend uses the same USD-pegged continuity values, while a
// successful live response below always replaces these with current rates.
const FALLBACK_DISPLAY_RATES: Record<string, number> = {
  USD: 1,
  AED: 3.6725,
  INR: 86,
  QAR: 3.64,
};
/** Initial countries enabled for the public selector. CMS country status is
 * authoritative after setup: enabling another country makes it available. */
export const PUBLIC_HEADER_COUNTRY_CODES = [
  "LU", "SG", "IE", "QA", "CH", "NO", "AE", "US", "DK", "NL", "IS",
  "AU", "SE", "AT", "BE", "DE", "CA", "FI", "IL", "GB", "NZ", "FR",
  "JP", "KR", "IN", "CN",
] as const;
const listeners = new Set<() => void>();
let state: CurrencyState = { code: "USD", baseCode: "USD", rates: { USD: 1 }, loading: true, isStale: false, forced: false, countryCode: "", countrySource: "unknown" };
let loadPromise: Promise<void> | null = null;

function emit(next: Partial<CurrencyState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribeCurrency(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getCurrencySnapshot() {
  return state;
}

function localeCountry(): string {
  if (typeof navigator === "undefined") return "";
  try {
    return new Intl.Locale(navigator.language).region || "";
  } catch {
    return navigator.language.split("-")[1]?.toUpperCase() || "";
  }
}

async function loadCurrency() {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const savedAtStart = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    const savedCountryAtStart = typeof window !== "undefined" ? localStorage.getItem(COUNTRY_STORAGE_KEY) : null;
    // Leave `country` unset on the first call: the backend then geolocates
    // by request IP (cf-ipcountry / x-vercel-ip-country), which is what
    // should decide the default currency, not the browser's language
    // setting (an expat or a traveller with an English OS would otherwise
    // always get resolved to the "wrong" country). Locale is only used as a
    // last-resort fallback when no IP-derived country is available at all
    // (e.g. local dev with no CDN in front of the API).
    const [ratesResult, contextResult, settingsResult] = await Promise.allSettled([
      api.get("/currency/rates", { params: { base: "USD" } }),
      api.get("/currency/context"),
      api.get("/settings/public"),
    ]);
    const rateData = ratesResult.status === "fulfilled" ? ratesResult.value.data?.data : null;
    let contextData = contextResult.status === "fulfilled" ? contextResult.value.data?.data : null;
    let detectedCountrySource = String(contextData?.country_source || "unknown").toLowerCase();
    if (!contextData?.country_code) {
      const localeFallback = localeCountry();
      if (localeFallback) {
        try {
          const fallbackResult = await api.get("/currency/context", { params: { country: localeFallback } });
          contextData = fallbackResult.data?.data ?? contextData;
          if (contextData?.country_code) detectedCountrySource = "locale";
        } catch {
          // keep the original (IP-less) contextData; format() below still
          // falls back to USD.
        }
      }
    }
    const publicSettings = settingsResult.status === "fulfilled" ? settingsResult.value.data?.data : null;
    // Do not let a partial deployed rate payload make a selected country and
    // its currency disagree (e.g. Qatar flag with INR). Merge the narrow
    // continuity set first, then prefer every live backend value.
    const rates = { ...FALLBACK_DISPLAY_RATES };
    for (const [key, raw] of Object.entries(rateData?.rates ?? {})) {
      const code = key.trim().toUpperCase();
      const rate = Number(raw);
      if (/^[A-Z]{3}$/.test(code) && Number.isFinite(rate) && rate > 0) rates[code] = rate;
    }

    const detectedCountry = String(contextData?.country_code || "").toUpperCase();
    const latestSavedCountry = typeof window !== "undefined" ? localStorage.getItem(COUNTRY_STORAGE_KEY) : null;
    const preferredCountry = String(latestSavedCountry || savedCountryAtStart || detectedCountry || "").toUpperCase();
    const countrySource = latestSavedCountry || savedCountryAtStart
      ? "saved"
      : detectedCountrySource === "cdn" || detectedCountrySource === "ip" || detectedCountrySource === "locale"
        ? detectedCountrySource
        : "unknown";

    // An admin-set site currency is a strict override: every visitor sees it,
    // no per-browser choice. Gated on the separate "force_site_currency"
    // toggle, NOT merely on "currency" being non-blank - "currency" also
    // doubles as the default booking/tour currency and always has a value
    // (defaults to USD), so using its presence alone would force-lock the
    // selector for every site out of the box with no way to opt back out.
    const forceEnabled = String(publicSettings?.force_site_currency || "").toLowerCase() === "true";
    const siteCurrency = String(publicSettings?.currency || "").toUpperCase();
    if (forceEnabled && siteCurrency && rates[siteCurrency]) {
      emit({
        baseCode: "USD",
        rates,
        code: siteCurrency,
        loading: false,
        isStale: Boolean(rateData?.is_stale),
        rateDate: rateData?.rate_date || undefined,
        forced: true,
        countryCode: preferredCountry,
        countrySource,
      });
      return;
    }

    const detected = String(contextData?.currency || "USD").toUpperCase();
    // Re-read storage after the requests finish. The selector is usable while
    // rates load, so the visitor may have chosen a currency after this load
    // began; using only the value captured above would overwrite that choice.
    const latestSaved = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    const preferred = String(latestSaved || savedAtStart || detected || "USD").toUpperCase();
    emit({
      baseCode: "USD",
      rates,
      code: rates[preferred] ? preferred : "USD",
      loading: false,
      isStale: Boolean(rateData?.is_stale),
      rateDate: rateData?.rate_date || undefined,
      countryCode: preferredCountry,
      countrySource,
      forced: false,
    });
  })().catch(() => emit({ loading: false, isStale: true }));
  return loadPromise;
}

/** Clears rates after an admin setting change and reloads on the next hook mount. */
export function invalidateCurrencyCache() {
  loadPromise = null;
  emit({ rates: { USD: 1 }, baseCode: "USD", loading: true, forced: false });
  if (typeof window !== "undefined") void loadCurrency();
}

/**
 * Pins the display currency to a logged-in portal user's own currency
 * (Supplier.currency, delivered as `portal_currency` on /dashboard/me).
 *
 * This is a DISPLAY preference only. Money the platform actually owes or
 * pays - ledger entries, payouts, invoices - keeps the currency it was
 * transacted in, because converting it would state a figure that does not
 * match the real payout and drifts with the FX rate. See
 * services/supplier_ledger.py, which groups totals per currency for the
 * same reason.
 *
 * An admin's site-wide forced currency still wins over this.
 */
export function setPortalCurrency(code: string | null | undefined) {
  if (state.forced) return;
  const normalized = (code || "").toUpperCase();
  if (!normalized) return;
  if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, normalized);
  // Rates may still be loading on first paint; the load completes by reading
  // STORAGE_KEY back, so the value set above is picked up either way.
  if (state.rates[normalized]) emit({ code: normalized });
}

export function setDisplayCurrency(code: string) {
  if (state.forced) return;
  const normalized = code.toUpperCase();
  // Before the rates request resolves, the selector displays its supported
  // fallback currencies. Preserve a click made during that window; the
  // completed load will validate it against the returned rates and emit it.
  if (!state.rates[normalized] && !state.loading) return;
  if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, normalized);
  if (state.rates[normalized]) emit({ code: normalized });
}

/** Manually overrides the browsing country - persisted the same way as
 * currency, and (unless an admin has forced a single site-wide currency)
 * also re-derives the suggested currency for that country, matching the
 * same "currency follows country" auto-detection logic used on first
 * load. A visitor who then picks a different currency via setDisplayCurrency
 * still wins - this only sets the country-implied suggestion. */
export async function setDisplayCountry(code: string, preferredCurrency?: string) {
  const normalized = code.toUpperCase();
  if (typeof window !== "undefined") localStorage.setItem(COUNTRY_STORAGE_KEY, normalized);
  emit({ countryCode: normalized, countrySource: "manual" });
  if (state.forced) return;
  // The country record already carries its own currency (countries.currency_code,
  // populated by the geo seed), so switch immediately off that instead of making
  // the user wait on - or silently lose the change to - the /currency/context
  // round-trip below. The request still runs as the authoritative fallback.
  const preferred = (preferredCurrency || "").toUpperCase();
  if (preferred && /^[A-Z]{3}$/.test(preferred)) {
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, preferred);
    if (state.rates[preferred]) {
      emit({ code: preferred });
      return;
    }
    if (state.loading) {
      // Country data can arrive before the rates request. Persist the
      // country-implied currency now so loadCurrency's post-request storage
      // re-read applies it instead of restoring the previous (usually USD)
      // selection. Reflect it in the trigger immediately as well; price
      // conversion begins as soon as its rate is available.
      emit({ code: preferred });
      return;
    }
  }
  try {
    const res = await api.get("/currency/context", { params: { country: normalized } });
    const nextCurrency = String(res.data?.data?.currency || "").toUpperCase();
    if (nextCurrency && state.rates[nextCurrency]) {
      if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, nextCurrency);
      emit({ code: nextCurrency });
    }
  } catch {
    // Keep the existing currency selection if the lookup fails.
  }
}

export function useCurrency() {
  const snapshot = useSyncExternalStore(subscribeCurrency, getCurrencySnapshot, getCurrencySnapshot);

  useEffect(() => {
    void loadCurrency();
    const syncStoredCurrency = (event: StorageEvent) => {
      if (event.newValue == null) return;
      if (event.key === STORAGE_KEY && !state.forced) {
        const normalized = event.newValue.toUpperCase();
        if (state.rates[normalized]) emit({ code: normalized });
      } else if (event.key === COUNTRY_STORAGE_KEY) {
        emit({ countryCode: event.newValue.toUpperCase(), countrySource: "saved" });
      }
    };
    window.addEventListener("storage", syncStoredCurrency);
    return () => {
      window.removeEventListener("storage", syncStoredCurrency);
    };
  }, []);

  // Memoized on the actual rate/code data (not recreated every render) --
  // several pages pass these into a useEffect's dependency array (e.g. to
  // reformat fetched prices), and an unmemoized function there is a new
  // reference every render, which re-triggers that effect every render in
  // an infinite fetch loop.
  const convert = useCallback((amount: number | string | null | undefined, fromCurrency = "USD") => {
    const value = Number(amount ?? 0);
    const source = fromCurrency.trim().toUpperCase();
    const sourceRate = snapshot.rates[source];
    const targetRate = snapshot.rates[snapshot.code];
    if (!Number.isFinite(value) || !sourceRate || !targetRate) return value;
    return (value / sourceRate) * targetRate;
  }, [snapshot.rates, snapshot.code]);

  const outputCode = useCallback((fromCurrency: string) => {
    const source = fromCurrency.trim().toUpperCase();
    const sourceRate = snapshot.rates[source];
    const targetRate = snapshot.rates[snapshot.code];
    return sourceRate && targetRate ? snapshot.code : source;
  }, [snapshot.rates, snapshot.code]);

  const format = useCallback(
    (amount: number | string | null | undefined, fromCurrency = "USD") => formatCurrency(convert(amount, fromCurrency), outputCode(fromCurrency)),
    [convert, outputCode],
  );
  const formatCompact = useCallback(
    (amount: number | string | null | undefined, fromCurrency = "USD") => formatCurrencyCompact(convert(amount, fromCurrency), outputCode(fromCurrency)),
    [convert, outputCode],
  );
  /** Formats an amount that was actually settled/recorded in `currency`
   * (a captured payment, an invoice total, a payout) without running it
   * through FX conversion - converting a real historical transaction to
   * the viewer's ambient display currency would show a number that was
   * never actually charged/paid, and breaks reconciliation against
   * gateway settlement reports. Use `format` only for values that are
   * genuinely meant to be browsed/compared across currencies. */
  const formatExact = useCallback(
    (amount: number | string | null | undefined, currency = "USD") => formatCurrency(amount, currency.trim().toUpperCase()),
    [],
  );

  // Tables can show the selected equivalent without losing the actual
  // invoiced, captured or settled amount needed for reconciliation.
  const formatRecord = useCallback((amount: number | string | null | undefined, currency?: string | null) => {
    const source = currency?.trim().toUpperCase() || "USD";
    const recorded = formatExact(amount, source);
    if (outputCode(source) === source) return recorded;
    return `${format(amount, source)} (recorded ${recorded})`;
  }, [format, formatExact, outputCode]);

  // Never add unconverted currencies or label a partial sum as a total.
  const formatTotal = useCallback((rows: { amount: string | number; currency: string }[]) => {
    let total = 0;
    for (const { amount, currency } of rows) {
      if (!currency || outputCode(currency) !== snapshot.code || !Number.isFinite(Number(amount))) {
        return "Conversion unavailable";
      }
      total += convert(amount, currency);
    }
    return formatExact(total, snapshot.code);
  }, [convert, formatExact, outputCode, snapshot.code]);

  return {
    ...snapshot,
    symbol: currencySymbol(snapshot.code),
    currencies: Object.keys(snapshot.rates).sort().map((currencyCode) => ({
      code: currencyCode,
      name: currencyCode,
      symbol: currencySymbol(currencyCode),
    })),
    setCode: setDisplayCurrency,
    setCountry: setDisplayCountry,
    convert,
    outputCode,
    format,
    formatCompact,
    formatExact,
    formatRecord,
    formatTotal,
  };
}
