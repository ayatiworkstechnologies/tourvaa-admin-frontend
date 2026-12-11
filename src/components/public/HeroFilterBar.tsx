"use client";

import { FormEvent, Fragment, type KeyboardEvent as ReactKeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LuCalendarDays as Calendar, LuCheck as Check, LuChevronDown as ChevronDown, LuChevronLeft as ChevronLeft, LuChevronRight as ChevronRight, LuCompass as Compass, LuMinus as Minus, LuPlus as Plus, LuSearch as Search, LuSparkles as Sparkles, LuSun as Sun, LuX as X, LuArrowRight as ArrowRight } from "react-icons/lu";
import FlagIcon from "@/components/ui/FlagIcon";
import { fetchPublicTours } from "@/lib/api/publicClient";
import { fetchExternalToursConfig, fetchViatorDestinationUrl } from "@/lib/api/externalTours";

const MONTH_CODES: Record<string, string> = {
  Jan: "01",
  Feb: "02",
  Mar: "03",
  Apr: "04",
  May: "05",
  Jun: "06",
  Jul: "07",
  Aug: "08",
  Sep: "09",
  Oct: "10",
  Nov: "11",
  Dec: "12",
};

function travelDateToMonth(value: string): string {
  const match = value.match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!match) return "";
  const code = MONTH_CODES[match[1] as keyof typeof MONTH_CODES];
  return code ? `${match[2]}-${code}` : "";
}

// Duration choice that opens partner (Viator) experiences instead of
// filtering Tourvaa's own tours.
const VIATOR_OPTION = "Viator Experiences";

function durationToRange(value: string): { min?: string; max?: string } {
  switch (value) {
    case "Day Tours":
      return { max: "1" };
    case "2 - 6 Days":
      return { min: "2", max: "6" };
    case "7 - 10 Days":
      return { min: "7", max: "10" };
    case "11 - 14 Days":
      return { min: "11", max: "14" };
    case "15+ Days":
      return { min: "15" };
    default: {
      const customMatch = value.match(/^Up to (\d+) Days?$/);
      if (customMatch) return { max: customMatch[1] };
      return {};
    }
  }
}

type DestinationCountry = {
  country_name: string;
  country_code: string;
  count?: number;
  // Published tours in this country (from /public/countries).
  tour_count?: number;
};

// Offer every country, with countries that have published tours first
// (busiest first), then countries without tours in alphabetical order.
function bookableCountries(countries: DestinationCountry[]): DestinationCountry[] {
  if (!countries.some((c) => typeof c.tour_count === "number")) return countries;
  return [...countries].sort((a, b) => (b.tour_count ?? 0) - (a.tour_count ?? 0) || a.country_name.localeCompare(b.country_name));
}

export default function HeroFilterBar({
  countries = [],
  onPanelOpenChange,
}: {
  countries?: DestinationCountry[];
  onPanelOpenChange?: (isOpen: boolean) => void;
}) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<"destination" | "date" | "duration" | "passengers" | null>(null);
  const [destination, setDestination] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [duration, setDuration] = useState("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  // Shows the separate "Viator Day Tours & Experiences" option when the
  // admin has that switched on (Admin -> Integrations -> Viator -> "Homepage
  // search"). "Day Tours" itself always filters Tourvaa's own tours.
  const [dayToursExternal, setDayToursExternal] = useState(false);
  useEffect(() => {
    let active = true;
    fetchExternalToursConfig().then((cfg) => active && setDayToursExternal(Boolean(cfg?.show_on_homepage)));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  useEffect(() => {
    onPanelOpenChange?.(open !== null);
  }, [open, onPanelOpenChange]);

  const openViatorExperiences = () => {
    // Open synchronously so the browser does not block the partner tab while
    // the backend records the outbound click and builds the destination URL.
    setDuration(VIATOR_OPTION);
    setOpen(null);
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    fetchViatorDestinationUrl({ country: destination || undefined, source: "home" })
      .then((url) => {
        if (tab) tab.location.href = url;
        else window.location.href = url;
      })
      .catch(() => {
        tab?.close();
      });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (duration === VIATOR_OPTION && dayToursExternal) {
      openViatorExperiences();
      return;
    }
    // Day Tours and every multi-day duration use Tourvaa's own tour search
    // (unchanged); only the Viator option above leaves it.
    const params = new URLSearchParams();
    if (destination) params.set("country", destination);
    const departureMonth = travelDateToMonth(travelDate);
    if (departureMonth) {
      params.set("departure_month", departureMonth);
    }
    const { min, max } = durationToRange(duration);
    if (min) params.set("min_days", min);
    if (max) params.set("max_days", max);
    params.set("adults", String(adults));
    params.set("children", String(children));
    router.push(`/tours?${params.toString()}`);
    setOpen(null);
  };

  const fieldClass = (name: typeof open) =>
    `hero-filter-field group flex min-h-[58px] w-full items-center justify-start rounded-xl px-4 py-2.5 text-left outline-none transition hover:bg-slate-50/80 focus:outline-none focus-visible:outline-none sm:px-6 md:min-h-[72px] lg:min-h-[56px] lg:px-5 lg:py-2 ${
      open === name ? "is-active bg-slate-50/95" : "bg-white"
    }`;

  const fieldWrapClass = (name: typeof open) =>
    `relative rounded-xl border border-slate-200 m-0.5 md:m-1 ${name === "duration" ? "lg:w-[224px]" : "lg:w-[176px]"} ${open === name ? "z-[110]" : "z-0"}`;

  const displayDestination = destination || "Select country";
  const displayDate = travelDate === "Anytime" ? "Flexible / Anytime" : travelDate || "Select date";
  const displayDuration = duration === "Any Duration" ? "Any Duration" : duration || "Choose Duration";
  const displayPassengers =
    adults === 2 && children === 1 && !destination && !travelDate && !duration
      ? "2 Adults, 1 child"
      : `${adults} Adult${adults !== 1 ? "s" : ""}${
          children > 0 ? `, ${children} child${children > 1 ? "ren" : ""}` : ""
        }`;

  const bookable = bookableCountries(countries);
  const countryList = bookable;

  const togglePanel = (panel: typeof open) => {
    const isOpening = open !== panel;
    setOpen(isOpening ? panel : null);
    if (isOpening && window.matchMedia("(max-width: 639px)").matches) {
      requestAnimationFrame(() => {
        wrapperRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  };

  // Tour lengths (number_of_days) for the chosen country - or all tours when
  // none is chosen - so the duration panel can show how many tours each
  // option matches instead of letting visitors pick a dead end.
  const [tourDays, setTourDays] = useState<number[] | null>(null);
  useEffect(() => {
    let active = true;
    setTourDays(null);
    fetchPublicTours({ limit: 100, page: 1, ...(destination ? { country: destination } : {}) })
      .then((res) => {
        if (active) setTourDays((res.items || []).map((t) => t.number_of_days).filter((d): d is number => typeof d === "number"));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [destination]);

  return (
    <div ref={wrapperRef} className="hero-filter-enter relative z-50 mx-auto w-full max-w-[980px] lg:w-fit lg:max-w-[920px] text-slate-900">
      <form
        onSubmit={submit}
        className="hero-filter-bar grid grid-cols-2 overflow-visible rounded-[18px] border border-white/90 bg-white/95 p-2 shadow-[0_18px_45px_rgba(15,23,42,0.2)] backdrop-blur-sm lg:flex lg:items-center"
      >
        {/* 1. Where to? */}
        <div className={fieldWrapClass("destination")}>
          <button
            type="button"
            onClick={() => togglePanel("destination")}
            className={fieldClass("destination")}
            aria-expanded={open === "destination"}
          >
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-semibold text-pub-accent">
                Where to?
              </span>
              <span className="flex w-full items-center justify-between gap-1">
                <span className={`min-w-0 flex-1 truncate text-sm sm:text-[15px] font-medium ${destination ? "text-slate-900" : "text-slate-600"}`}>
                  {displayDestination}
                </span>
                <ChevronDown
                  size={16}
                  className={`text-slate-400 shrink-0 transition-transform duration-200 group-hover:text-slate-700 ${
                    open === "destination" ? "rotate-180 text-pub-accent" : ""
                  }`}
                />
              </span>
            </div>
          </button>
          {open === "destination" && (
            <DestinationPanel
              countries={countryList}
              selected={destination}
              onSelect={(value) => {
                setDestination(value);
                setOpen(null);
              }}
              onClear={() => setDestination("")}
            />
          )}
        </div>

        {/* 2. When? */}
        <div className={fieldWrapClass("date")}>
          <button
            type="button"
            onClick={() => togglePanel("date")}
            className={fieldClass("date")}
            aria-expanded={open === "date"}
          >
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-semibold text-pub-accent">
                When?
              </span>
              <span className="flex w-full items-center justify-between gap-1">
                <span className={`min-w-0 flex-1 truncate text-sm sm:text-[15px] font-medium ${travelDate ? "text-slate-900" : "text-slate-600"}`}>
                  {displayDate}
                </span>
                <ChevronDown
                  size={16}
                  className={`text-slate-400 shrink-0 transition-transform duration-200 group-hover:text-slate-700 ${
                    open === "date" ? "rotate-180 text-pub-accent" : ""
                  }`}
                />
              </span>
            </div>
          </button>
          {open === "date" && (
            <DatePanel
              selected={travelDate}
              onApply={(value) => {
                setTravelDate(value);
                setOpen(null);
              }}
              onClear={() => setTravelDate("")}
            />
          )}
        </div>

        {/* 3. How Many Days? */}
        <div className={fieldWrapClass("duration")}>
          <button
            type="button"
            onClick={() => togglePanel("duration")}
            className={fieldClass("duration")}
            aria-expanded={open === "duration"}
          >
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-semibold text-pub-accent">
                How Many Days?
              </span>
              <span className="flex w-full items-center justify-between gap-1">
                <span className={`min-w-0 flex-1 truncate text-sm sm:text-[15px] font-medium ${duration ? "text-slate-900" : "text-slate-600"}`}>
                  {displayDuration}
                </span>
                <ChevronDown
                  size={16}
                  className={`text-slate-400 shrink-0 transition-transform duration-200 group-hover:text-slate-700 ${
                    open === "duration" ? "rotate-180 text-pub-accent" : ""
                  }`}
                />
              </span>
            </div>
          </button>
          {open === "duration" && (
            <DurationPanel
              tourDays={tourDays}
              destination={destination}
              dayToursExternal={dayToursExternal}
              selected={duration}
              onSelect={(val) => {
                setDuration(val);
                setOpen(null);
              }}
              onViatorSelect={openViatorExperiences}
              onClear={() => setDuration("")}
            />
          )}
        </div>

        {/* 4. Who's going? */}
        <div className={fieldWrapClass("passengers")}>
          <button
            type="button"
            onClick={() => togglePanel("passengers")}
            className={fieldClass("passengers")}
            aria-expanded={open === "passengers"}
          >
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-semibold text-pub-accent">
                Who&apos;s going?
              </span>
              <span className="flex w-full items-center justify-between gap-1">
                <span className={`min-w-0 flex-1 truncate text-sm sm:text-[15px] font-medium ${adults !== 2 || children !== 0 ? "text-slate-900" : "text-slate-600"}`}>
                  {displayPassengers}
                </span>
                <ChevronDown
                  size={16}
                  className={`text-slate-400 shrink-0 transition-transform duration-200 group-hover:text-slate-700 ${
                    open === "passengers" ? "rotate-180 text-pub-accent" : ""
                  }`}
                />
              </span>
            </div>
          </button>
          {open === "passengers" && (
            <PassengerPanel
              adults={adults}
              childCount={children}
              setAdults={setAdults}
              setChildren={setChildren}
              onApply={() => setOpen(null)}
            />
          )}
        </div>

        {/* 5. Search Button */}
        <div className="col-span-2 p-1 lg:col-auto">
          <button
            type="submit"
            className="hero-search-button relative flex h-12 min-w-[130px] w-full items-center justify-center gap-2 overflow-hidden rounded-[10px] bg-pub-primary px-7 text-sm font-extrabold text-white shadow-[0_8px_18px_rgba(11,31,58,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-pub-primary-dark hover:shadow-[0_12px_24px_rgba(11,31,58,0.28)] active:scale-[0.98] md:h-14 lg:h-[56px] lg:min-w-[118px] lg:w-auto lg:px-5"
          >
            <Search size={16} className="stroke-[2.5]" />
            <span>Search</span>
          </button>
        </div>
      </form>
    </div>
  );
}

const basePanelClass =
  "hero-filter-panel absolute top-[calc(100%+12px)] z-[100] rounded-2xl sm:rounded-3xl border border-slate-150 bg-white p-3 sm:p-4 text-left shadow-[0_24px_60px_rgba(15,23,42,0.25)] ring-1 ring-slate-900/5 animate-in fade-in zoom-in-95 duration-200";

/* -------------------------------------------------------------
 * 1. UPGRADED DESTINATION PANEL
 * ------------------------------------------------------------- */
function DestinationPanel({
  countries,
  selected,
  onSelect,
  onClear,
}: {
  countries: DestinationCountry[];
  selected: string;
  onSelect: (value: string) => void;
  onClear: () => void;
}) {
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    if (!search.trim()) return countries;
    const q = search.trim().toLocaleLowerCase();
    return countries.filter((c) => c.country_name.toLocaleLowerCase().includes(q));
  }, [countries, search]);
  const currentActiveIndex = filtered.length ? Math.min(activeIndex, filtered.length - 1) : -1;

  const optionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (currentActiveIndex < 0) return;
    optionsRef.current
      ?.querySelector<HTMLElement>(`#destination-country-option-${currentActiveIndex}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [currentActiveIndex]);

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && filtered.length) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % filtered.length);
    } else if (event.key === "ArrowUp" && filtered.length) {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter" && currentActiveIndex >= 0) {
      event.preventDefault();
      onSelect(filtered[currentActiveIndex].country_name);
    }
  };

  const optionId = (index: number) => `destination-country-option-${index}`;

  return (
    <div className={`${basePanelClass} left-0 w-[calc(100vw-2rem)] max-w-[340px] translate-x-0 sm:w-[400px] sm:max-w-[calc(100vw-2rem)] lg:w-full lg:min-w-[360px] lg:max-w-sm`}>
      {/* Header & Search Bar */}
      <div className="relative mb-3">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setActiveIndex(0); }}
          onKeyDown={handleSearchKeyDown}
          role="combobox"
          aria-label="Enter destination"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded="true"
          aria-controls="destination-country-options"
          aria-activedescendant={currentActiveIndex >= 0 ? optionId(currentActiveIndex) : undefined}
          placeholder="Enter destination"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-8 py-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
          autoFocus
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-700"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between px-1 mb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Popular Destinations
        </span>
        {selected && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-bold text-[#d95d2c] hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      {/* Destination List */}
      <div ref={optionsRef} id="destination-country-options" role="listbox" aria-label="Popular destinations and countries" className="max-h-56 space-y-1 overflow-y-auto overscroll-contain pr-1 no-scrollbar sm:max-h-64 lg:max-h-72">
        {filtered.length > 0 ? (
          filtered.map((country, index) => {
            const isSelected = selected === country.country_name;
            const isActive = index === currentActiveIndex;
            const hasTours = (country.tour_count ?? 0) > 0;
            // Divider between the countries with tours and the rest.
            const startsOthers = !hasTours && typeof country.tour_count === "number" && index > 0 && (filtered[index - 1].tour_count ?? 0) > 0;
            return (
              <Fragment key={country.country_code || country.country_name}>
              {startsOthers && (
                <p role="presentation" className="px-1 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">More countries</p>
              )}
              <button
                type="button"
                id={optionId(index)}
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onMouseMove={() => setActiveIndex(index)}
                onClick={() => onSelect(country.country_name)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                  isSelected
                    ? "bg-pub-primary text-white shadow-sm"
                    : isActive ? "bg-slate-100 text-slate-900" : "text-slate-800 hover:bg-slate-100/80"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FlagIcon
                    countryCode={country.country_code}
                    className="h-4 w-5 shrink-0 rounded-sm border border-slate-200 shadow-xs"
                  />
                  <span className="truncate">{country.country_name}</span>
                </div>
                <span className="flex shrink-0 items-center gap-1.5">
                  {hasTours && (
                    <span className={`text-[10px] font-semibold ${isSelected ? "text-white/70" : "text-slate-400"}`}>
                      {country.tour_count} tour{country.tour_count === 1 ? "" : "s"}
                    </span>
                  )}
                  {isSelected && <Check size={15} className="text-[#d95d2c]" />}
                </span>
              </button>
              </Fragment>
            );
          })
        ) : (
          <div className="py-8 text-center text-xs text-slate-400">
            {countries.length ? "No matching destinations found." : "No destinations available."}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------
 * 2. UPGRADED DATE PANEL
 * ------------------------------------------------------------- */
function monthMeta(monthsAhead: number) {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth() + monthsAhead, 1);
  return {
    label: new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(first),
    shortMonth: new Intl.DateTimeFormat("en", { month: "short" }).format(first),
    monthIndex: first.getMonth(),
    year: first.getFullYear(),
    start: first.getDay(),
    days: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(),
    monthsAhead,
  };
}

function DatePanel({
  selected,
  onApply,
  onClear,
}: {
  selected: string;
  onApply: (value: string) => void;
  onClear: () => void;
}) {
  const [mode, setMode] = useState<"flexible" | "specific">("flexible");
  const [monthOffset, setMonthOffset] = useState(0);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(new Intl.DateTimeFormat("en", { month: "short" }).format(now));
  const [anytime, setAnytime] = useState(false);

  const months = [
    { short: "Jan", season: "Winter" },
    { short: "Feb", season: "Winter" },
    { short: "Mar", season: "Spring" },
    { short: "Apr", season: "Spring" },
    { short: "May", season: "Spring" },
    { short: "Jun", season: "Summer" },
    { short: "Jul", season: "Summer" },
    { short: "Aug", season: "Summer" },
    { short: "Sep", season: "Autumn" },
    { short: "Oct", season: "Autumn" },
    { short: "Nov", season: "Autumn" },
    { short: "Dec", season: "Winter" },
  ];

  return (
    <div className={`${basePanelClass} left-auto right-0 w-[calc(100vw-2rem)] max-w-[340px] translate-x-0 md:w-[540px] md:max-w-[calc(100vw-2rem)] lg:w-[540px] lg:max-w-[calc(100vw-3rem)]`}>
      {/* Switcher Tabs */}
      <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div className="flex rounded-xl bg-slate-100/90 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode("flexible")}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
              mode === "flexible"
                ? "bg-white text-slate-950 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Sparkles size={13} className="text-pub-accent" />
            <span>Calendar View</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("specific")}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
              mode === "specific"
                ? "bg-white text-slate-950 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Calendar size={13} className="text-pub-accent" />
            <span>Month Picker</span>
          </button>
        </div>

        {selected && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-bold text-pub-accent hover:underline"
          >
            Clear Selection
          </button>
        )}
      </div>

      {mode === "flexible" ? (
        <div>
          {/* One calendar is shown on phones to keep the date panel compact;
              larger layouts retain the paired-month planning view. */}
          <div className="grid gap-5 sm:grid-cols-2">
            <CalendarMonth
              {...monthMeta(monthOffset)}
              selected={selected}
              onSelect={onApply}
              onPrev={() => setMonthOffset((v) => Math.max(0, v - 1))}
              onNext={() => setMonthOffset((v) => v + 1)}
              canPrev={monthOffset > 0}
            />
            <div className="hidden sm:block">
              <CalendarMonth
                {...monthMeta(monthOffset + 1)}
                selected={selected}
                onSelect={onApply}
                onPrev={() => setMonthOffset((v) => Math.max(0, v - 1))}
                onNext={() => setMonthOffset((v) => v + 1)}
                canPrev={false}
                showNextOnly
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <button
              type="button"
              onClick={() => onApply("Anytime")}
              className="inline-flex items-center gap-1 font-bold text-pub-primary hover:text-pub-secondary transition"
            >
              <span>I&apos;m flexible anytime</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
            <span className="text-[11px] text-slate-400">Select any departure date</span>
          </div>
        </div>
      ) : (
        /* Month & Year Selection View */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900">Select Departure Year & Month</h4>
              <p className="text-[11px] text-slate-400">Pick when you want to travel</p>
            </div>
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                aria-label="Previous year"
                disabled={year <= now.getFullYear()}
                onClick={() => setYear((v) => Math.max(now.getFullYear(), v - 1))}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition font-bold ${
                  year <= now.getFullYear()
                    ? "opacity-30 cursor-not-allowed text-slate-300"
                    : "hover:bg-white text-slate-600"
                }`}
              >
                <ChevronLeft size={15} />
              </button>
              <span className="px-3 text-xs font-bold text-slate-900">{year}</span>
              <button
                type="button"
                aria-label="Next year"
                onClick={() => setYear((v) => v + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white font-bold text-slate-600 transition"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* 12 Months Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {months.map(({ short, season }, mIndex) => {
              const isPicked = !anytime && month === short;
              const isPastMonth = year === now.getFullYear() && mIndex < now.getMonth();

              return (
                <button
                  key={short}
                  type="button"
                  disabled={isPastMonth}
                  onClick={() => {
                    setMonth(short);
                    setAnytime(false);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border p-2.5 text-center transition ${
                    isPastMonth
                      ? "opacity-30 cursor-not-allowed bg-slate-50 border-slate-100 text-slate-300 pointer-events-none line-through"
                      : isPicked
                      ? "border-pub-primary bg-pub-primary text-white shadow-md"
                      : "border-slate-150 hover:border-slate-300 hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <span className="text-xs font-black">{short}</span>
                  <span
                    className={`text-[9px] font-semibold mt-0.5 ${
                      isPicked ? "text-white/80" : "text-slate-400"
                    }`}
                  >
                    {season}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => {
                setAnytime(true);
                onApply("Anytime");
              }}
              className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                anytime
                  ? "border-pub-accent bg-pub-accent/10 text-pub-accent"
                  : "border-slate-200 hover:bg-slate-50 text-slate-700"
              }`}
            >
              Anytime / Flexible
            </button>

            <button
              type="button"
              onClick={() => onApply(anytime ? "Anytime" : `${month} ${year}`)}
              className="rounded-xl bg-pub-primary px-6 py-2 text-xs font-bold text-white shadow-md transition hover:bg-pub-primary-dark"
            >
              Apply Date
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarMonth({
  label,
  shortMonth,
  monthIndex,
  year,
  start,
  days,
  selected,
  onSelect,
  onPrev,
  onNext,
  canPrev = true,
  showNextOnly = false,
}: {
  label: string;
  shortMonth: string;
  monthIndex: number;
  year: number;
  start: number;
  days: number;
  selected: string;
  onSelect: (value: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
  canPrev?: boolean;
  showNextOnly?: boolean;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <div className="bg-white">
      {/* Month Header & Controls */}
      <div className="mb-3 flex items-center justify-between px-1">
        <h5 className="text-xs font-bold text-slate-950">{label}</h5>
        <div className="flex items-center gap-1">
          {!showNextOnly && onPrev && (
            <button
              type="button"
              disabled={!canPrev}
              onClick={onPrev}
              className={`flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 transition ${
                canPrev ? "hover:bg-slate-100 text-slate-700" : "opacity-30 cursor-not-allowed text-slate-300"
              }`}
            >
              <ChevronLeft size={14} />
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition"
            >
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Weekday Names */}
      <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
      </div>

      {/* Day Cells */}
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold">
        {Array.from({ length: start }).map((_, i) => (
          <span key={`blank-${i}`} className="aspect-square" />
        ))}
        {Array.from({ length: days }).map((_, i) => {
          const dayNum = i + 1;
          const formatted = `${String(dayNum).padStart(2, "0")} ${shortMonth} ${year}`;
          const isSelected = selected === formatted;

          const cellDate = new Date(year, monthIndex, dayNum);
          cellDate.setHours(0, 0, 0, 0);
          const isPast = cellDate < today;

          return (
            <button
              type="button"
              key={formatted}
              disabled={isPast}
              onClick={() => onSelect(formatted)}
              className={`aspect-square rounded-xl flex items-center justify-center font-bold text-xs transition duration-150 ${
                isPast
                  ? "opacity-25 cursor-not-allowed text-slate-400 hover:bg-transparent pointer-events-none line-through"
                  : isSelected
                  ? "bg-pub-primary text-white shadow-md scale-105"
                  : "text-slate-800 hover:bg-slate-100 hover:text-slate-950"
              }`}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------
 * 3. UPGRADED DURATION PANEL
 * ------------------------------------------------------------- */
const DURATION_PRESETS = [
  { label: "Day Tours", icon: Sun },
  { label: "2 - 6 Days", icon: Calendar },
  { label: "7 - 10 Days", icon: Calendar },
  { label: "11 - 14 Days", icon: Calendar },
  { label: "15+ Days", icon: Calendar },
  { label: "Any Duration", icon: Calendar, accent: true },
];

function DurationPanel({
  tourDays,
  destination,
  dayToursExternal,
  selected,
  onSelect,
  onViatorSelect,
  onClear,
}: {
  tourDays: number[] | null;
  destination: string;
  dayToursExternal: boolean;
  selected: string;
  onSelect: (value: string) => void;
  onViatorSelect: () => void;
  onClear: () => void;
}) {
  // Same min/max rule the tours API applies to number_of_days.
  const countFor = (label: string) => {
    if (!tourDays) return null;
    const { min, max } = durationToRange(label);
    return tourDays.filter((d) => (!min || d >= Number(min)) && (!max || d <= Number(max))).length;
  };
  const [customOpen, setCustomOpen] = useState(false);
  const [sliderVal, setSliderVal] = useState(1);

  return (
    <div className={`${basePanelClass} left-0 w-[calc(100vw-2rem)] max-w-[280px] translate-x-0 sm:w-[320px] sm:max-w-[calc(100vw-2rem)] lg:w-full lg:min-w-[300px] lg:max-w-xs`}>
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <h4 className="text-xs font-bold text-slate-900">Duration</h4>
        {selected && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-bold text-[#d95d2c] hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      {/* Duration Cards */}
      <div className="grid grid-cols-2 gap-1.5">
        {DURATION_PRESETS.map(({ label, icon: Icon, accent }) => {
          const isSelected = selected === label;
          const count = accent ? null : countFor(label);
          const empty = count === 0;
          return (
            <button
              key={label}
              type="button"
              disabled={empty && !isSelected}
              title={empty ? `No ${label.toLowerCase()} tours${destination ? ` in ${destination}` : ""} yet` : undefined}
              onClick={() => onSelect(label)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isSelected
                  ? "border-pub-accent bg-white text-pub-primary shadow-sm"
                  : "border-slate-150 hover:border-slate-300 hover:bg-slate-50 text-slate-800 disabled:hover:bg-transparent"
              }`}
            >
              <Icon
                size={13}
                className={isSelected || accent ? "text-[#d95d2c]" : "text-slate-400"}
              />
              <span className="text-[11px] font-bold leading-tight">{label}</span>
              {count !== null && <span className="ml-auto text-[10px] font-semibold text-slate-400">{count}</span>}
            </button>
          );
        })}
      </div>
      {destination && tourDays !== null && (
        <p className="mt-2 px-0.5 text-[10px] text-slate-400">Tourvaa tour counts for {destination}</p>
      )}

      {/* Partner inventory - separate from Tourvaa's own Day Tours above;
          opens Day Tours & Experiences (booked on Viator). */}
      {dayToursExternal && (
        <button
          type="button"
          onClick={onViatorSelect}
          aria-label="Open Viator Day Tours and Experiences"
          className={`mt-1.5 flex w-full items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition ${
            selected === VIATOR_OPTION
              ? "border-pub-accent bg-white text-pub-primary shadow-sm"
              : "border-slate-150 hover:border-slate-300 hover:bg-slate-50 text-slate-800"
          }`}
        >
          <Compass size={13} className="text-teal-600" />
          <span className="text-[11px] font-bold leading-tight">Viator Day Tours &amp; Experiences</span>
          <span className="ml-auto rounded-full bg-teal-600 px-1.5 py-[1px] text-[8px] font-black uppercase tracking-wide text-white">Partner</span>
        </button>
      )}

      {/* Custom Range (collapsible) */}
      <div className="mt-2 border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setCustomOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg px-1 py-1.5 text-left transition hover:bg-slate-50"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
            <Calendar size={13} className="text-slate-400" /> Custom Range
          </span>
          <ChevronRight size={14} className={`text-slate-400 transition-transform ${customOpen ? "rotate-90" : ""}`} />
        </button>

        {customOpen && (
          <div className="mt-1.5 px-1 pb-1">
            <input
              aria-label="Custom trip duration"
              type="range"
              min="1"
              max="30"
              value={sliderVal}
              onChange={(e) => setSliderVal(Number(e.target.value))}
              onMouseUp={() => onSelect(`Up to ${sliderVal} Days`)}
              onTouchEnd={() => onSelect(`Up to ${sliderVal} Days`)}
              className="w-full accent-pub-primary cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[11px] font-bold text-slate-700">
              <span>1 day</span>
              <span>{sliderVal} day{sliderVal === 1 ? "" : "s"}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------
 * 4. UPGRADED PASSENGER PANEL
 * ------------------------------------------------------------- */
function PassengerPanel({
  adults,
  childCount,
  setAdults,
  setChildren,
  onApply,
}: {
  adults: number;
  childCount: number;
  setAdults: (value: number) => void;
  setChildren: (value: number) => void;
  onApply: () => void;
}) {
  return (
    <div className={`${basePanelClass} left-auto right-0 w-[calc(100vw-2rem)] max-w-[280px] translate-x-0 md:w-[360px] md:max-w-[calc(100vw-2rem)] lg:w-full lg:min-w-[330px] lg:max-w-sm`}>
      <div className="mb-2 px-1 md:mb-3">
        <h4 className="text-xs font-bold text-slate-900">Traveller Details</h4>
        <p className="text-[11px] text-slate-400">Select number of passengers</p>
      </div>

      <div className="space-y-2 divide-y divide-slate-100 md:space-y-3">
        <PassengerRow
          title="Adults"
          subtitle="Ages 12 and above"
          value={adults}
          min={1}
          max={15}
          onChange={setAdults}
        />

        <div className="pt-2 md:pt-3">
          <PassengerRow
            title="Children"
            subtitle="Ages 3 to 11 years"
            value={childCount}
            min={0}
            max={10}
            onChange={setChildren}
          />
        </div>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-2 md:mt-5 md:pt-3">
        <button
          type="button"
          onClick={onApply}
          className="w-full rounded-xl bg-pub-primary py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-pub-primary-dark hover:shadow-lg md:py-3"
        >
          Confirm Travellers
        </button>
      </div>
    </div>
  );
}

function PassengerRow({
  title,
  subtitle,
  value,
  min,
  max,
  onChange,
}: {
  title: string;
  subtitle: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between py-0.5 md:py-1">
      <div>
        <span className="block text-xs font-bold text-slate-900">{title}</span>
        <span className="block text-[11px] text-slate-400">{subtitle}</span>
      </div>

      <div className="flex items-center gap-2 md:gap-2.5">
        <button
          type="button"
          aria-label={`Decrease ${title}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className={`flex h-7 w-7 items-center justify-center rounded-xl border border-slate-200 transition md:h-8 md:w-8 ${
            value <= min
              ? "opacity-30 cursor-not-allowed text-slate-300"
              : "hover:bg-slate-100 text-slate-700 active:scale-95"
          }`}
        >
          <Minus size={13} />
        </button>

        <span className="w-6 text-center text-sm font-black text-slate-900">
          {value}
        </span>

        <button
          type="button"
          aria-label={`Increase ${title}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className={`flex h-7 w-7 items-center justify-center rounded-xl border border-slate-200 transition md:h-8 md:w-8 ${
            value >= max
              ? "opacity-30 cursor-not-allowed text-slate-300"
              : "hover:bg-slate-100 text-slate-700 active:scale-95"
          }`}
        >
          <Plus size={13} />
        </button>
      </div>
    </div>
  );
}
