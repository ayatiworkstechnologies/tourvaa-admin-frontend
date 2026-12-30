"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal, preconnect } from "react-dom";
import Link from "next/link";
import {
  LuArrowRight as ArrowRight,
  LuCheck as Check,
  LuChevronDown as ChevronDown,
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuChevronUp as ChevronUp,
  LuCompass as Compass,
  LuHeart as Heart,
  LuHotel as Hotel,
  LuMapPin as MapPin,
  LuMessageCircle as MessageCircle,
  LuMinus as Minus,
  LuPlus as Plus,
  LuShieldCheck as ShieldCheck,
  LuSparkles as Sparkles,
  LuStar as Star,
  LuUser as User,
  LuUsers as Users,
  LuUtensils as Utensils,
  LuX as X,
  LuBus as Bus,
  LuWallet as Wallet,
  LuBox as Box,
  LuMap as MapIcon,
  LuShare2 as Share2,
  LuClock as Clock,
  LuFlame as Flame,
  LuBadgePercent as BadgePercent,
  LuCamera as Camera,
  LuTicket as Ticket,
  LuFileText as FileText,
  LuCheckCheck as CheckCheck,
  LuCar as Car,
  LuArrowLeftRight as ArrowLeftRight,
  LuSun as Sun,
  LuGauge as Gauge,
  LuActivity as Activity,
  LuCalendar as Calendar,
  LuPlay as Play,
} from "react-icons/lu";
import publicApi, { PublicTourDetail } from "@/lib/api/publicClient";
import { destinationUrl, slugifyTourSegment } from "@/lib/utils/tourUrl";
import { useCurrency } from "@/hooks/useCurrency";
import { mediaUrl } from "@/lib/utils/mediaUrl";
import { getTourPriceSummary } from "@/lib/tours/tourPriceSummary";
import {
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeVideoId,
} from "@/lib/tours/youtubeVideo";
import MarketingImage from "@/components/public/MarketingImage";
import ExternalExperiencesSection from "@/components/public/external/ExternalExperiencesSection";
import {
  MAX_COMPARE_ITEMS,
  useTravelStore,
  type TravelItem,
} from "@/providers/TravelStoreProvider";

type Props = {
  tour: PublicTourDetail;
  images: string[];
  initialTravelDate: string;
  initialDepartureMonth: string;
  initialAdults: number;
  initialChildren: number;
  onTravelDateChange?: (travelDate: string) => void;
  onBook: (selection: {
    travelDate: string;
    adults: number;
    children: number;
    agentAction?: "reserve" | "full";
    addOns?: Array<{ kind: "accommodation" | "activity" | "extension"; id: number }>;
  }) => void;
  agentBooking?: boolean;
  onWishlist: () => void;
  wishlisted: boolean;
  modal?: React.ReactNode;
};

type PublicPriceQuote = {
  currency: string;
  base_amount: string;
  group_discount_amount: string;
  supplier_offer_discount_amount: string;
  discount_amount: string;
  tax_amount: string;
  surcharge_amount: string;
  final_amount: string;
};

type GalleryPhoto = { url: string; title?: string; caption?: string };
type GalleryMedia =
  | ({ kind: "photo" } & GalleryPhoto)
  | { kind: "youtube"; videoId: string; url: string; title?: string; caption?: string };

function renderItemIcon(
  icon: string | null | undefined,
  FallbackIcon: typeof Check,
  colorClass: string,
) {
  if (icon && /^https?:\/\//i.test(icon)) {
    return (
      <MarketingImage
        src={icon}
        alt=""
        width={16}
        height={16}
        className="mt-0.5 h-4 w-4 shrink-0 rounded object-cover"
      />
    );
  }
  if (icon) {
    return (
      <span className="mt-0.5 shrink-0 text-base leading-none">{icon}</span>
    );
  }
  return (
    <FallbackIcon
      size={16}
      className={`mt-0.5 shrink-0 stroke-[3] ${colorClass}`}
    />
  );
}

function splitList(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(
      (item) => item && !/^activities:?$/i.test(item) && !/^-+$/.test(item),
    )
    .map((item) => item.replace(/^-\s*/, ""));
}

function TextParagraphs({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n+/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);

  return (
    <div className="space-y-3">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={className}>
          {paragraph}
        </p>
      ))}
    </div>
  );
}

function groupTierLabel(personsFrom: number, personsTo: number | null): string {
  return personsTo != null
    ? `${personsFrom}–${personsTo} travellers`
    : `${personsFrom}+ travellers`;
}

type DepartureDateItem = {
  id: string;
  date: string;
  /** YYYY-MM-DD, for API calls (date above is display-formatted). */
  isoDate: string;
  seats: string;
  urgent: boolean;
  slotsRemaining: number | null;
  dayOfWeek?: string;
  dayNumber?: string;
  monthShort?: string;
};

type MonthGroup = {
  name: string;
  key: string;
  dates: DepartureDateItem[];
};

function seatsLeftLabel(slots: number): string {
  return `${slots} ${slots === 1 ? "seat" : "seats"} left`;
}

function toIsoDate(val?: string | null): string {
  if (!val) return "";
  const s = decodeURIComponent(val).replace(/\+/g, " ").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, "0")}-${dmyMatch[1].padStart(2, "0")}`;
  }
  if (s.includes("T")) return s.split("T")[0];
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return s;
}

// Kept for the structured-itinerary presentation variant that can be enabled
// without changing the stored CMS format.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function parseItineraryDetail(
  raw: string,
): { title: string | null; body: string }[] {
  if (!raw || typeof raw !== "string") return [];
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const legacyTitleRegexSource = String.raw`
    /*
    /(?:^|\n|(?<=[.!?"]\s+))([A-Z0-9][A-Za-z0-9\s&'/–-\-]+:)\s*/g;
    */
    /(?:^|\n|(?<=[.!?"]\s+))([A-Z0-9][-A-Za-z0-9\s&'/\u2013\u2014]+:)\s*/g;
`;
  // Keep heading parsing compatible with hyphens and typographic dashes.
  void legacyTitleRegexSource;
  const titleRegex = /(?:^|\n|(?<=[.!?"]\s+))([A-Z0-9][-A-Za-z0-9\s&'/\u2013\u2014]+:)\s*/g;
  const matches = [...normalized.matchAll(titleRegex)];

  if (matches.length > 0) {
    const blocks: { title: string | null; body: string }[] = [];
    if (matches[0].index > 0) {
      const pre = normalized.slice(0, matches[0].index).trim();
      if (pre) blocks.push({ title: null, body: pre });
    }
    for (let i = 0; i < matches.length; i++) {
      const match = matches[i];
      const title = match[1].replace(/:$/, "").trim();
      const contentStart = match.index + match[0].length;
      const contentEnd =
        i + 1 < matches.length ? matches[i + 1].index : normalized.length;
      const body = normalized.slice(contentStart, contentEnd).trim();
      blocks.push({ title, body });
    }
    return blocks;
  }

  const paragraphs = normalized
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs.map((p) => {
    const colonIdx = p.indexOf(":");
    if (colonIdx > 0 && colonIdx < 60 && /^[A-Z]/.test(p)) {
      return {
        title: p.slice(0, colonIdx).trim(),
        body: p.slice(colonIdx + 1).trim(),
      };
    }
    return { title: null, body: p };
  });
}

// Only warm the player connection when the visitor approaches a video.
// The iframe and its scripts still wait for the gallery to open.
function prepareTourVideo() {
  preconnect("https://www.youtube-nocookie.com");
}

// Fullscreen photo and YouTube gallery modal. The iframe is only mounted for
// the selected video item, so closing the modal stops playback immediately.
function LightboxModal({
  media,
  initialIndex,
  title,
  onClose,
}: {
  media: GalleryMedia[];
  initialIndex: number;
  title?: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % media.length);
      if (e.key === "ArrowLeft")
        setIndex((i) => (i - 1 + media.length) % media.length);
      if (e.key === "Tab") {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), iframe, a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [media.length, onClose]);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  // While open: stop the page scrolling behind the gallery, and hide the
  // floating third-party widgets (Elfsight "EN" translator, chat) via
  // globals.css `body.lightbox-open` -- the Elfsight picker floats at a very
  // high z-index and was sitting exactly on top of the close button.
  useEffect(() => {
    document.body.classList.add("lightbox-open");
    return () => document.body.classList.remove("lightbox-open");
  }, []);

  const current = media[index];
  const isVideo = current?.kind === "youtube";

  // Portalled to <body> at the top z-index so no ancestor stacking context
  // or floating widget can cover the controls.
  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title ?? "Tour media gallery"}
      className="fixed inset-0 z-[2147483000] flex flex-col bg-slate-950/95 backdrop-blur-md text-white animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
            {title ?? `Media ${index + 1} of ${media.length} · ${isVideo ? "Video" : "Photo"}`}
          </span>
          {!title && current?.title && (
            <span className="hidden sm:inline text-sm font-semibold text-white/90">
              · {current.title}
            </span>
          )}
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label={title ? `Close ${title}` : "Close media gallery"}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      <div className="relative flex-1 flex items-center justify-center p-4 sm:p-8">
        {media.length > 1 && (
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() =>
              setIndex((i) => (i - 1 + media.length) % media.length)
            }
            className="absolute left-4 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition cursor-pointer"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        <div className="relative h-full w-full max-w-5xl flex items-center justify-center">
          {isVideo && current?.kind === "youtube" ? (
            <iframe
              src={getYouTubeEmbedUrl(current.videoId, true)}
              title={`YouTube video: ${current.title || "Tour video"}`}
              className="h-full w-full rounded-xl bg-black"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <MarketingImage
              src={current?.url || ""}
              alt={current?.title || `Tour photo ${index + 1}`}
              fill
              sizes="100vw"
              className="object-contain"
              priority
            />
          )}
        </div>

        {media.length > 1 && (
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => setIndex((i) => (i + 1) % media.length)}
            className="absolute right-4 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition cursor-pointer"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      <div className="px-6 py-4 bg-slate-950/80 border-t border-white/10">
        {current?.caption && (
          <p className="text-center text-xs sm:text-sm text-white/80 max-w-2xl mx-auto mb-3">
            {current.caption}
          </p>
        )}
        {media.length > 1 && (
          <div className="flex items-center justify-center gap-2 overflow-x-auto py-1 scrollbar-none">
            {media.map((item, pIdx) => (
              <button
                key={pIdx}
                type="button"
                onClick={() => setIndex(pIdx)}
                aria-label={`View ${item.kind === "youtube" ? "video" : "photo"}: ${item.title || `Media ${pIdx + 1}`}`}
                aria-pressed={index === pIdx}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition cursor-pointer ${
                  index === pIdx
                    ? "border-amber-400 ring-2 ring-amber-400/50 scale-105"
                    : "border-white/20 opacity-60 hover:opacity-100"
                }`}
              >
                <MarketingImage
                  src={item.url}
                  alt=""
                  fill
                  sizes="80px"
                  className="object-cover"
                />
                {item.kind === "youtube" && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                    <Play size={16} fill="currentColor" />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function ItineraryPdfPreview({
  previewUrl,
  fallbackUrl,
  onClose,
}: {
  previewUrl: string;
  fallbackUrl?: string;
  onClose: () => void;
}) {
  const [resolvedPreviewUrl, setResolvedPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("lightbox-open");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("lightbox-open");
    };
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    setResolvedPreviewUrl(null);
    setPreviewError("");

    void fetch(previewUrl, { signal: controller.signal })
      .then(async (response) => {
        const isPdf = response.ok && response.headers.get("content-type")?.toLowerCase().includes("pdf");
        await response.body?.cancel();
        if (isPdf) {
          setResolvedPreviewUrl(previewUrl);
        } else if (fallbackUrl) {
          setResolvedPreviewUrl(fallbackUrl);
        } else {
          setPreviewError("The itinerary PDF is temporarily unavailable. Please try again shortly.");
        }
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name === "AbortError") return;
        if (fallbackUrl) setResolvedPreviewUrl(fallbackUrl);
        else setPreviewError("The itinerary PDF is temporarily unavailable. Please try again shortly.");
      });

    return () => controller.abort();
  }, [fallbackUrl, previewUrl]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Itinerary PDF preview"
      className="fixed inset-0 z-[2147483000] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="flex h-[min(850px,calc(100vh-1.5rem))] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:h-[min(850px,calc(100vh-3rem))]">
        <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black text-slate-900">Itinerary &amp; trip notes</p>
            <p className="text-xs text-slate-500">Preview the supplier-provided PDF.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close itinerary preview" className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"><X size={20} /></button>
        </div>
        {resolvedPreviewUrl ? (
          <iframe title="Itinerary PDF preview" src={resolvedPreviewUrl} className="min-h-0 flex-1 bg-slate-100" />
        ) : previewError ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-sm font-semibold text-slate-600">{previewError}</div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-sm font-semibold text-slate-500">Loading itinerary PDF…</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

// Upper bound for the traveller steppers only when the tour publishes neither a
// group size nor departure seats; availability is still enforced by the server.
function StyleFact({
  icon,
  label,
  value,
  detail,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="group flex flex-col justify-between rounded-2xl border border-slate-100/90 bg-gradient-to-b from-slate-50/70 via-white to-white p-4.5 transition-all duration-200 hover:border-blue-200 hover:shadow-xs">
      <div>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-100/80 bg-orange-50 text-[#ef6b36] shadow-2xs transition-transform group-hover:scale-105">
            {icon}
          </div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            {label}
          </p>
        </div>
        <p className="mt-3 text-[15px] font-black leading-snug text-[#0B2A52]">
          {value}
        </p>
      </div>
      {detail && (
        <p className="mt-2.5 border-t border-slate-100/80 pt-2 text-xs leading-relaxed text-slate-500 font-normal">
          {detail}
        </p>
      )}
    </div>
  );
}

interface StepStyle {
  bg: string;
  ring: string;
  dotBg: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

// 4 distinct vibrant colors for Physical rating:
// Step 0: Relaxed  -> Emerald Green (#10b981)
// Step 1: Easy     -> Vibrant Ocean Blue (#0284c7)
// Step 2: Moderate -> Warm Golden Amber (#f59e0b)
// Step 3: Serious  -> Coral / Crimson Red (#ef4444)
const PHYSICAL_STEP_STYLES: StepStyle[] = [
  {
    bg: "bg-[#10b981]",
    ring: "ring-[#10b981]/25",
    dotBg: "bg-[#10b981]",
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-700",
    badgeBorder: "border-emerald-200/80",
  },
  {
    bg: "bg-[#0284c7]",
    ring: "ring-[#0284c7]/25",
    dotBg: "bg-[#0284c7]",
    badgeBg: "bg-sky-50",
    badgeText: "text-sky-700",
    badgeBorder: "border-sky-200/80",
  },
  {
    bg: "bg-[#f59e0b]",
    ring: "ring-[#f59e0b]/25",
    dotBg: "bg-[#f59e0b]",
    badgeBg: "bg-amber-50",
    badgeText: "text-amber-700",
    badgeBorder: "border-amber-200/80",
  },
  {
    bg: "bg-[#ef4444]",
    ring: "ring-[#ef4444]/25",
    dotBg: "bg-[#ef4444]",
    badgeBg: "bg-red-50",
    badgeText: "text-red-700",
    badgeBorder: "border-red-200/80",
  },
];

// Highlight colors based on pace for Tour Pace (3 rounds: Relaxed, Medium, Fast):
const PACE_STEP_STYLES: StepStyle[] = [
  {
    bg: "bg-[#10b981]",
    ring: "ring-[#10b981]/25",
    dotBg: "bg-[#10b981]",
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-700",
    badgeBorder: "border-emerald-200/80",
  },
  {
    bg: "bg-[#f59e0b]",
    ring: "ring-[#f59e0b]/25",
    dotBg: "bg-[#f59e0b]",
    badgeBg: "bg-amber-50",
    badgeText: "text-amber-700",
    badgeBorder: "border-amber-200/80",
  },
  {
    bg: "bg-[#ef4444]",
    ring: "ring-[#ef4444]/25",
    dotBg: "bg-[#ef4444]",
    badgeBg: "bg-rose-50",
    badgeText: "text-rose-700",
    badgeBorder: "border-rose-200/80",
  },
];

function RatingGuide({
  title,
  value,
  steps,
}: {
  title: string;
  value: string;
  steps: string[];
  multi?: boolean;
}) {
  const isPace = title.toLowerCase().includes("pace") || steps.length === 3;
  const stylesList = isPace ? PACE_STEP_STYLES : PHYSICAL_STEP_STYLES;

  const normalizedValue = value
    .replace(/modreate/gi, "moderate")
    .replace(/\s*,\s*/g, ", ")
    .trim();

  const rawTokens = normalizedValue
    .toLowerCase()
    .split(/[,&/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const resolveIndex = (token: string): number => {
    const exact = steps.findIndex((s) => s.toLowerCase() === token);
    if (exact !== -1) return exact;

    if (["hard", "serious", "strenuous", "challenging", "difficult"].includes(token)) {
      const idx = steps.findIndex((s) => s.toLowerCase() === "serious");
      if (idx !== -1) return idx;
    }
    if (["moderate", "medium", "balanced"].includes(token)) {
      const target = isPace ? "medium" : "moderate";
      const idx = steps.findIndex((s) => s.toLowerCase() === target);
      if (idx !== -1) return idx;
    }
    if (["relaxed", "relaxing"].includes(token)) {
      const idx = steps.findIndex((s) => s.toLowerCase() === "relaxed");
      if (idx !== -1) return idx;
    }
    if (["easy", "light"].includes(token)) {
      const idx = steps.findIndex((s) => s.toLowerCase() === "easy");
      if (idx !== -1) return idx;
      if (isPace) return 0;
    }
    if (["fast", "fast-paced", "active", "speedy"].includes(token)) {
      const idx = steps.findIndex((s) => s.toLowerCase() === "fast");
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const matchedIndices = rawTokens
    .map(resolveIndex)
    .filter((idx) => idx !== -1);

  if (matchedIndices.length === 0) {
    steps.forEach((step, idx) => {
      if (normalizedValue.toLowerCase().includes(step.toLowerCase())) {
        matchedIndices.push(idx);
      }
    });
  }

  const highestTargetIndex =
    matchedIndices.length > 0 ? Math.max(...matchedIndices) : 0;
  const currentStepIndex = Math.min(
    Math.max(highestTargetIndex, 0),
    steps.length - 1
  );

  const activeStyle = stylesList[currentStepIndex] || stylesList[0];
  // Earlier records could contain prose such as “Moderate, with temple
  // visits and road travel”. Tour Style is an at-a-glance rating, so show the
  // selected pace level only rather than repeating descriptive filler.
  const displayLabel = isPace
    ? (["Relaxed", "Moderate", "Fast"][currentStepIndex] || "Moderate")
    : (steps[currentStepIndex] || normalizedValue);

  return (
    <div className="animate-rating-guide-in rounded-[22px] border border-[#C9DAEE] bg-gradient-to-b from-white via-slate-50/30 to-slate-50/70 p-4 shadow-[0_8px_20px_-18px_rgba(15,42,82,0.45)] transition-colors sm:p-5 motion-reduce:animate-none">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${activeStyle.badgeBorder} ${activeStyle.badgeBg} ${activeStyle.badgeText} shadow-2xs`}
          >
            {isPace ? <Gauge size={18} /> : <Activity size={18} />}
          </div>
          <div>
            <h3 className="text-[15px] font-black tracking-tight text-[#0B2A52] sm:text-base">
              {title}
            </h3>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
              {isPace
                ? "Daily sightseeing tempo"
                : "Activity & fitness demand"}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black capitalize shadow-2xs ${activeStyle.badgeBg} ${activeStyle.badgeText} ${activeStyle.badgeBorder}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${activeStyle.dotBg}`} />
          {displayLabel}
        </span>
      </div>

      {/* Saved pace/rating timeline */}
      <div
        className="mt-5 grid gap-2 sm:gap-2.5"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((step, index) => {
          const isActive =
            matchedIndices.length > 0
              ? matchedIndices.includes(index)
              : index === currentStepIndex;
          const stepStyle = stylesList[index] || stylesList[0];

          return (
            <div key={step} className="flex-1">
              <div
                className={`relative h-3.5 rounded-full transition-colors duration-300 ${
                  isActive
                    ? `${stepStyle.bg} animate-rating-step-in ring-4 ${stepStyle.ring} shadow-sm motion-reduce:animate-none`
                    : "bg-[#b9d9f8] border border-sky-200/60"
                }`}
                title={`${step}${isActive ? " (Active)" : ""}`}
              />
            </div>
          );
        })}
      </div>

      {/* Step labels */}
      <div
        className="mt-3 grid gap-2 text-xs sm:gap-2.5"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((step, index) => {
          const isActive =
            matchedIndices.length > 0
              ? matchedIndices.includes(index)
              : index === currentStepIndex;
          const stepStyle = stylesList[index] || stylesList[0];

          return (
            <div
              key={step}
              className={`flex flex-col items-center gap-1 transition-colors ${
                isActive
                  ? "font-black text-[#0B2A52]"
                  : "font-semibold text-slate-400"
              }`}
            >
              <span>{step}</span>
              <span
                className={`h-1 rounded-full transition-colors ${
                  isActive
                    ? `${stepStyle.dotBg} animate-rating-marker-in w-3.5 motion-reduce:animate-none`
                    : "bg-transparent w-1"
                }`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

const MAX_TRAVELLERS_CEILING = 99;

export default function TourDetailExperience({
  tour,
  images,
  initialTravelDate,
  initialDepartureMonth,
  initialAdults,
  initialChildren,
  onTravelDateChange,
  onBook,
  agentBooking = false,
  onWishlist,
  wishlisted,
  modal,
}: Props) {
  const { format } = useCurrency();
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [itineraryPreviewOpen, setItineraryPreviewOpen] = useState(false);

  const destination = tour.country_name || tour.city_name || "Destination";
  const countryToursUrl = `/tours/${slugifyTourSegment(destination) || "worldwide"}`;
  const itineraryPreviewUrl = tour.brochure_pdf ? `/api/public/tours/${tour.id}/brochure?inline=1` : `/api/public/tours/${tour.id}/itinerary`;
  const itineraryFallbackUrl = tour.brochure_pdf && (/^https:\/\/res\.cloudinary\.com\//i.test(tour.brochure_pdf) || tour.brochure_pdf.startsWith("/storage/")) ? tour.brochure_pdf : undefined;
  const city = tour.city_name || "";
  const title = tour.title || "Tour Experience";
  const dayCount = tour.number_of_days || tour.itineraries?.length || 1;
  const durationLabel =
    [
      tour.number_of_hours != null && tour.number_of_hours > 0
        ? `${tour.number_of_hours} Hours`
        : "",
      tour.number_of_days != null && tour.number_of_days > 0
        ? `${tour.number_of_days} Day${tour.number_of_days > 1 ? "s" : ""}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ") ||
    tour.overview?.duration_text ||
    (dayCount > 0 ? `${dayCount} Day Experience` : "");

  const countryFlag = tour.country_flag || "";
  const startLocation = tour.start_location || city || destination;
  const finishLocation =
    tour.finish_location || tour.overview?.end_location || city || destination;
  const routeSummary =
    startLocation && finishLocation && startLocation !== finishLocation
      ? `${startLocation} → ${finishLocation}`
      : startLocation;
  const tourPace = tour.overview?.tour_pace?.trim() || "";
  const physicalRating = tour.overview?.physical_rating?.trim() || "";
  const groupSizeLabel = tour.min_booking_size && tour.max_group_size
    ? `${tour.min_booking_size}–${tour.max_group_size} per vehicle`
    : tour.max_group_size
      ? `Up to ${tour.max_group_size} per vehicle`
      : tour.overview?.group_size?.trim() || "";
  const vehicleStyle = tour.overview?.vehicle_style?.trim() || "";
  const guideStyleLabels: Record<string, string> = {
    driver_guide: "Driver-guide",
    dedicated_guide: "Dedicated guide and driver",
    driver_only: "Driver only",
  };
  const guideStyle = guideStyleLabels[tour.overview?.guide_style || ""] || "";
  const overviewPreviewText = (tour.long_description || "")
    .replace(/\s+/g, " ")
    .trim();
  const overviewHasSupportingDetails = Boolean(
    tour.overview?.why_choose_this_tour ||
      tour.overview?.ideal_for ||
      tour.overview?.transportation_summary ||
      tour.overview?.accommodation_summary ||
      tour.map_image ||
      tour.tour_video_url,
  );
  const overviewCanCollapse =
    Boolean(overviewPreviewText) &&
    (overviewPreviewText.length > 280 ||
      (tour.long_description || "").trim().split(/\n\s*\n+/).filter(Boolean).length > 1 ||
      overviewHasSupportingDetails);

  // 100% Dynamic Photo Gallery from Backend
  const galleryItems = useMemo(() => {
    const photos: { url: string; title?: string; caption?: string }[] = [];
    const seen = new Set<string>();

    const addPhoto = (
      url: string | null | undefined,
      titleText?: string,
      capText?: string,
    ) => {
      if (!url) return;
      const resolved = mediaUrl(url);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        photos.push({
          url: resolved,
          title: titleText || title,
          caption: capText || "",
        });
      }
    };

    // Primary banner
    addPhoto(tour.banner_image, title, tour.subtitle || "");

    // Mobile cover
    addPhoto(tour.mobile_cover_image, title);

    // Gallery array from CMS
    if (tour.gallery && tour.gallery.length > 0) {
      tour.gallery.forEach((g) => {
        addPhoto(
          g.image_url,
          g.title || g.caption || title,
          g.caption || g.alt_text,
        );
      });
    }

    // Itineraries images
    if (tour.itineraries && tour.itineraries.length > 0) {
      tour.itineraries.forEach((it) => {
        addPhoto(it.image, it.title, it.short_description);
        if (it.images && it.images.length > 0) {
          it.images.forEach((img) => addPhoto(img, it.title));
        }
      });
    }

    // Additional passed images
    if (images && images.length > 0) {
      images.forEach((img) => addPhoto(img));
    }

    return photos;
  }, [
    tour.banner_image,
    tour.mobile_cover_image,
    tour.gallery,
    tour.itineraries,
    images,
    title,
    tour.subtitle,
  ]);

  const youtubeVideoId = getYouTubeVideoId(tour.tour_video_url);
  const galleryMediaItems = useMemo<GalleryMedia[]>(() => {
    const items: GalleryMedia[] = galleryItems.map((photo) => ({ kind: "photo", ...photo }));
    if (youtubeVideoId) {
      const video: GalleryMedia = {
        kind: "youtube",
        videoId: youtubeVideoId,
        url: getYouTubeThumbnailUrl(youtubeVideoId),
        title: `${title} video`,
      };
      // Keep the video visible in the existing five-tile mosaic whenever
      // there is at least one tour photo, while preserving the lead photo.
      items.splice(Math.min(1, items.length), 0, video);
    }
    return items;
  }, [galleryItems, title, youtubeVideoId]);

  // Keep itinerary image carousels photo-only; the tour gallery uses the
  // mixed media list above.
  const mosaicItems = galleryMediaItems;

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [routeMapOpen, setRouteMapOpen] = useState(false);
  const routeMapButtonRef = useRef<HTMLButtonElement>(null);
  const [lightboxMedia, setLightboxMedia] = useState<GalleryMedia[]>([]);

  const openLightbox = (
    idx = 0,
    photos?: GalleryPhoto[],
  ) => {
    // A day itinerary's carousel is intentionally separate from the tour's
    // complete gallery. Clicking a day image must only browse that day's
    // supplied images, not every tour/gallery photo.
    const media = photos
      ? photos.map((photo) => ({ kind: "photo" as const, ...photo }))
      : mosaicItems;
    if (media.length === 0) return;
    setLightboxMedia(media);
    setLightboxIndex(Math.max(0, Math.min(idx, media.length - 1)));
    setLightboxOpen(true);
  };

  // Dynamic Departure Dates from Backend Calendar / Departures
  const realDates = useMemo(() => {
    const source = [...(tour.calendar || []), ...(tour.departures || [])];
    const map = new Map<
      string,
      { id: number | string; date: string; slots?: number; status?: string }
    >();
    // Hide departures inside the Minimum Advance Booking window -- booking
    // creation rejects them (tour_availability.assert_meets_advance_booking_window),
    // so offering them here only leads to an error at checkout.
    const earliest = new Date();
    earliest.setHours(0, 0, 0, 0);
    earliest.setDate(earliest.getDate() + Math.max(0, Number(tour.min_advance_booking_days ?? 0)));
    const earliestKey = `${earliest.getFullYear()}-${String(earliest.getMonth() + 1).padStart(2, "0")}-${String(earliest.getDate()).padStart(2, "0")}`;
    source.forEach((item) => {
      // A zero-seat date cannot be booked. Do not label it "Available" or
      // leave it selectable: the booking API would correctly reject it.
      const slots = item.slots ?? null;
      const isBookableStatus = !item.status || item.status === "available" || item.status === "active";
      if (
        item &&
        item.date &&
        isBookableStatus &&
        (slots == null || slots > 0) &&
        item.date.split("T")[0] >= earliestKey
      ) {
        const dateKey = item.date.split("T")[0];
        if (!map.has(dateKey)) {
          map.set(dateKey, item);
        }
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  }, [tour.calendar, tour.departures, tour.min_advance_booking_days]);

  const monthGroups: MonthGroup[] = useMemo(() => {
    const groupMap = new Map<string, DepartureDateItem[]>();
    const monthNameMap = new Map<string, string>();
    realDates.forEach((rd) => {
      const dObj = new Date(
        rd.date.includes("T") ? rd.date : `${rd.date}T00:00:00`,
      );
      if (Number.isNaN(dObj.getTime())) return;
      const year = dObj.getFullYear();
      const monthNum = dObj.getMonth() + 1;
      const monthKey = `${year}-${String(monthNum).padStart(2, "0")}`;
      const monthName = dObj.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
      const cardDate = dObj.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const dayOfWeek = dObj.toLocaleDateString("en-US", { weekday: "short" });
      const dayNumber = String(dObj.getDate());
      const monthShort = dObj.toLocaleDateString("en-US", { month: "short" });
      const slots = rd.slots ?? null;
      const seats =
        slots == null
          ? "Availability unavailable"
          : slots > 0
            ? seatsLeftLabel(slots)
            : "Sold out";

      if (!groupMap.has(monthKey)) {
        groupMap.set(monthKey, []);
        monthNameMap.set(monthKey, monthName);
      }
      groupMap.get(monthKey)!.push({
        id: String(rd.id || rd.date),
        date: cardDate,
        isoDate: rd.date.split("T")[0],
        seats,
        urgent: slots != null && slots > 0 && slots <= 5,
        slotsRemaining: slots,
        dayOfWeek,
        dayNumber,
        monthShort,
      });
    });

    if (initialDepartureMonth && !groupMap.has(initialDepartureMonth)) {
      const [year, month] = initialDepartureMonth.split("-").map(Number);
      groupMap.set(initialDepartureMonth, []);
      monthNameMap.set(initialDepartureMonth, new Date(year, month - 1, 1).toLocaleDateString("en-US", {
        month: "long", year: "numeric",
      }));
    }
    const sortedKeys = Array.from(groupMap.keys()).sort();
    return sortedKeys.map((key) => ({
      name: monthNameMap.get(key) || key,
      key,
      dates: groupMap.get(key)!,
    }));
  }, [realDates, initialDepartureMonth]);

  const [currentMonthIndex, setCurrentMonthIndex] = useState(0);
  const [datePageIndex, setDatePageIndex] = useState(0);
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const monthMenuRef = useRef<HTMLDivElement>(null);
  const safeMonthIndex = Math.min(
    Math.max(0, currentMonthIndex),
    Math.max(0, monthGroups.length - 1),
  );
  const currentMonth = useMemo(
    () =>
      monthGroups[safeMonthIndex] || {
        name: "No departures",
        key: "none",
        dates: [],
      },
    [monthGroups, safeMonthIndex],
  );
  const datePageCount = Math.max(1, Math.ceil(currentMonth.dates.length / 3));
  const safeDatePageIndex = Math.min(datePageIndex, datePageCount - 1);
  const visibleDepartureDates = currentMonth.dates.slice(
    safeDatePageIndex * 3,
    safeDatePageIndex * 3 + 3,
  );

  useEffect(() => {
    setDatePageIndex(0);
  }, [safeMonthIndex]);

  useEffect(() => {
    if (!monthMenuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (monthMenuRef.current && !monthMenuRef.current.contains(event.target as Node)) setMonthMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMonthMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [monthMenuOpen]);

  const [selectedDateId, setSelectedDateId] = useState<string>("");
  const initialMonthAppliedRef = useRef(false);
  const changeMonth = (index: number) => {
    setCurrentMonthIndex(index);
    if (initialDepartureMonth) {
      setSelectedDateId("");
      onTravelDateChange?.("");
    }
  };

  useEffect(() => {
    if (!initialDepartureMonth || initialMonthAppliedRef.current || monthGroups.length === 0) return;
    const requestedIndex = monthGroups.findIndex((month) => month.key === initialDepartureMonth);
    if (requestedIndex >= 0) {
      setCurrentMonthIndex(requestedIndex);
      initialMonthAppliedRef.current = true;
    }
  }, [initialDepartureMonth, monthGroups]);
  // The parent refreshes this tour after loading a date-sensitive quote.  Do
  // not treat that data refresh as a new navigation request: otherwise the
  // selected initial date pulls the month picker back after a traveller has
  // moved to another month.
  const appliedInitialTravelDateRef = useRef<string>("");

  useEffect(() => {
    const targetIso = toIsoDate(initialTravelDate);
    if (!targetIso || monthGroups.length === 0 || appliedInitialTravelDateRef.current === targetIso) return;

    for (let mIdx = 0; mIdx < monthGroups.length; mIdx++) {
      const found = monthGroups[mIdx].dates.find(
        (d) => d.isoDate === targetIso || toIsoDate(d.date) === targetIso
      );
      if (found && (found.slotsRemaining == null || found.slotsRemaining >= initialAdults + initialChildren)) {
        setCurrentMonthIndex(mIdx);
        setSelectedDateId(found.id);
        appliedInitialTravelDateRef.current = targetIso;
        return;
      }
    }
  }, [initialTravelDate, initialAdults, initialChildren, monthGroups]);

  useEffect(() => {
    if (initialDepartureMonth) return;
    const allDates = monthGroups.flatMap((month) => month.dates);
    if (
      allDates.length > 0 &&
      (!selectedDateId || !allDates.some((date) => date.id === selectedDateId))
    ) {
      setSelectedDateId(allDates[0].id);
    }
  }, [monthGroups, selectedDateId, initialDepartureMonth]);

  // Dynamic Pricing Tiers directly from Backend
  const pricingRows = useMemo(() => {
    return [...(tour.pricing || [])]
      .sort((a, b) => a.persons_from - b.persons_from);
  }, [tour.pricing]);

  const selectedDeparture = monthGroups
    .flatMap((month) => month.dates)
    .find((date) => date.id === selectedDateId);
  const selectedDepartureIso = selectedDeparture?.isoDate || toIsoDate(selectedDeparture?.date);
  const hasBookingDate = Boolean(selectedDepartureIso);
  const requestedDateUnavailable = Boolean(initialTravelDate && !selectedDeparture && monthGroups.length > 0);

  // The price is date-sensitive. Notify the owning page whenever the
  // traveller changes departure so it reloads the server-authoritative
  // seasonal discount and pricing rows.
  useEffect(() => {
    if (selectedDepartureIso) onTravelDateChange?.(selectedDepartureIso);
  }, [selectedDepartureIso, onTravelDateChange]);
  // A booking may span more than one vehicle. The selected departure's
  // remaining calendar seats (not the per-vehicle group size) are the
  // authoritative booking limit.
  const maxTravellers = Math.max(
    1,
    selectedDeparture?.slotsRemaining ?? MAX_TRAVELLERS_CEILING,
  );
  // Prefer the stricter configured minimum or first active price slab so the
  // public selector never asks the API to price an unsupported party size.
  const minimumTravellers = Math.max(
    1,
    Number(tour.min_booking_size || 1),
    Number(pricingRows[0]?.persons_from || 1),
  );
  const [adults, setAdults] = useState(
    Math.min(Math.max(initialAdults || minimumTravellers, minimumTravellers - (initialChildren || 0)), maxTravellers),
  );
  const [children, setChildren] = useState(initialChildren || 0);

  useEffect(() => {
    setAdults((a) => {
      const clampedAdults = Math.min(a, maxTravellers);
      setChildren((c) =>
        Math.min(c, Math.max(0, maxTravellers - clampedAdults)),
      );
      return clampedAdults;
    });
  }, [maxTravellers]);

  useEffect(() => {
    if (adults + children < minimumTravellers && maxTravellers >= minimumTravellers) {
      setAdults((current) => Math.min(maxTravellers - children, Math.max(current, minimumTravellers - children)));
    }
  }, [adults, children, maxTravellers, minimumTravellers]);

  const travellerCount = adults + children;
  const meetsMinimumParty = travellerCount >= minimumTravellers;
  const selectedGroupTier = useMemo(() => {
    const idx = pricingRows.findIndex(
      (row) =>
        travellerCount >= row.persons_from &&
        (row.persons_to == null || travellerCount <= row.persons_to),
    );
    return idx === -1 ? 0 : idx;
  }, [pricingRows, travellerCount]);

  // Dynamic Price Calculations (Using Real Currency & Real Numbers from Tour)
  const tourCurrency = tour.currency || "USD";
  const baseRow = pricingRows[0];
  const selectedRow = pricingRows[selectedGroupTier] ?? baseRow;
  const unitPrice = Number(
    selectedRow?.price_per_person ??
      tour.discounted_price_per_person ??
      tour.price_start_per_person ??
      0,
  );
  const childUnitPrice = Number(
    selectedRow?.child_price_per_person ?? unitPrice,
  );
  const tourPrice = adults * unitPrice + children * childUnitPrice;

  // Real backend discount & reference prices
  const originalUnitPrice = Number(
    selectedRow?.original_price_per_person ?? unitPrice,
  );
  const originalChildUnitPrice = Number(
    selectedRow?.original_child_price_per_person ?? childUnitPrice,
  );
  // A selected group tier is its own price, not a discount from the first
  // tier. Comparing every tier with the first one made the local summary
  // invent a "group discount" and disagree with the checkout quote.
  const originalTourPrice =
    adults * originalUnitPrice + children * originalChildUnitPrice;
  const groupDiscount = 0;
  const fallbackTotalAmount = Math.max(0, tourPrice);

  // The selector's total is refined by the server booking quote preview.
  // When available, it accounts for server-side dates/taxes/fees; when loading
  // or offline, local slab calculation acts as an immediate seamless fallback.
  const [priceQuote, setPriceQuote] = useState<PublicPriceQuote | null>(null);
  const [isQuoting, setIsQuoting] = useState<boolean>(false);
  const quoteRequestIdRef = useRef(0);
  const [selectedEnhancementIds] = useState<string[]>([]);

  useEffect(() => {
    if (!tour.id || !selectedDepartureIso || adults + children < minimumTravellers) {
      quoteRequestIdRef.current += 1;
      setPriceQuote(null);
      setIsQuoting(false);
      return;
    }
    const requestId = ++quoteRequestIdRef.current;
    setIsQuoting(true);

    const timer = window.setTimeout(() => {
      publicApi
        .post(`/tours/${tour.id}/price-quote`, {
          travel_date: selectedDepartureIso,
          adults,
          children,
          optional_activity_ids: selectedEnhancementIds
            .filter((id) => id.startsWith("act-"))
            .map((id) => Number(id.slice(4)))
            .filter(Number.isSafeInteger),
          tour_extension_ids: selectedEnhancementIds
            .filter((id) => id.startsWith("ext-"))
            .map((id) => Number(id.slice(4)))
            .filter(Number.isSafeInteger),
        })
        .then((res) => {
          if (requestId === quoteRequestIdRef.current) {
            setPriceQuote(res.data?.data ?? null);
            setIsQuoting(false);
          }
        })
        .catch(() => {
          if (requestId === quoteRequestIdRef.current) {
            setIsQuoting(false);
          }
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
    };
  }, [tour.id, selectedDepartureIso, adults, children, minimumTravellers, selectedEnhancementIds]);

  const quotedTotal = Number(priceQuote?.final_amount);
  const hasQuote = Boolean(priceQuote && Number.isFinite(quotedTotal) && quotedTotal > 0);
  const totalAmount = hasQuote ? quotedTotal : fallbackTotalAmount;
  const pricingCurrency = priceQuote?.currency || tourCurrency;

  const fallbackPromoDiscount = Math.max(0, originalTourPrice - tourPrice);

  const quoteGroupDiscount = hasQuote
    ? Number(priceQuote?.group_discount_amount || 0)
    : groupDiscount;

  const quotePromotionDiscount = hasQuote
    ? Number(priceQuote?.discount_amount || 0)
    : fallbackPromoDiscount;

  const quoteTaxAmount = hasQuote ? Number(priceQuote?.tax_amount || 0) : 0;
  const quoteBookingFeeAmount = hasQuote
    ? Number(priceQuote?.surcharge_amount || 0)
    : 0;
  // Supplier offer savings are settlement-side: they already shape the quote
  // base and must not inflate the Tourvaa comparison price or customer savings.
  const priceSummary = getTourPriceSummary({
    finalAmount: totalAmount,
    taxAmount: quoteTaxAmount,
    feeAmount: quoteBookingFeeAmount,
    groupDiscountAmount: quoteGroupDiscount,
    promotionDiscountAmount: quotePromotionDiscount,
  });
  const { customerPriceAfterDiscounts, comparisonTotal: summaryTotalBeforeDiscounts, savings: totalDiscountAmount } = priceSummary;

  const displayedPerPersonPrice = Math.round(totalAmount / Math.max(1, travellerCount));

  // Supplier-discount saving on the selected tier: that tier's own pre-discount
  // total minus what is charged. Group-size saving is separate: how much less
  // the selected tier costs than the first (solo) tier, both after discount.
  // The API exposes the raw storefront and supplier-discounted stages. The
  // percentage fallback keeps older API deployments compatible.
  const tourvaaDiscountPercent = Number(tour.tourvaa_discount_percentage ?? 0);
  // The public badge shows only the Tourvaa offer when one exists; supplier
  // savings remain a separate pre-markup price stage.
  // Fixed-amount promotions depend on the booking subtotal, so show them
  // without claiming a percentage or fabricating a per-person sale price.
  const hasFixedDiscount = tour.has_fixed_discount === true;
  const todaysSpecialOfferPercent = Number(tour.discount_percentage ?? 0);
  const todaysSpecialOfferLabel = hasFixedDiscount
    ? "Offer eligibility checked at booking"
    : `Today's Special Offer (${todaysSpecialOfferPercent}% Discount)`;
  const hasSpecialOffer = hasFixedDiscount || todaysSpecialOfferPercent > 0;
  // "Starting from" is the cheapest tier (after discount), not the selected one.
  const cheapestRow = pricingRows.reduce<
    (typeof pricingRows)[number] | undefined
  >(
    (min, row) =>
      min === undefined || row.price_per_person < min.price_per_person
        ? row
        : min,
    undefined,
  );
  const startingUnitPrice = Number(cheapestRow?.price_per_person ?? unitPrice);
  const startingChildUnitPrice = Number(
    cheapestRow?.child_price_per_person ?? childUnitPrice,
  );
  const startingOriginalPrice = Number(
    cheapestRow?.original_price_per_person ?? startingUnitPrice,
  );
  // Current APIs include the raw storefront stage on each pricing row.  Older
  // cached responses did not, however, which made a real percentage offer
  // show only its final price.  Reconstruct the reference price from the
  // advertised percentage in that backwards-compatible case.
  const startingComparisonPrice = Number(
    tourvaaDiscountPercent > 0
      ? cheapestRow?.supplier_discounted_price_per_person ?? startingOriginalPrice
      : cheapestRow?.storefront_original_price_per_person ?? startingOriginalPrice,
  );
  const startingDiscountSaving = Math.max(
    0,
    startingComparisonPrice - startingUnitPrice,
  );
  const hasStartingPromotion = hasSpecialOffer && startingDiscountSaving > 0.005;
  const startingTierLabel = cheapestRow
    ? groupTierLabel(cheapestRow.persons_from, cheapestRow.persons_to)
    : "";
  // Live deposit offer for the selected date, from the same eligibility
  // rule checkout and booking creation enforce (GET
  // /tours/{id}/deposit-options -> tour_availability._deposit_window): a
  // deposit is only offered when booking more than X weeks before the
  // Minimum Advance cutoff. Customers get the tour's deposit terms ("Secure
  // with a Deposit"); agents use Reserve Now, Pay Later instead.
  const [depositOptions, setDepositOptions] = useState<{
    customer: { eligible: boolean; due_date: string | null; deposit_type: "percentage" | "fixed" | null; deposit_percentage: number | null; booking_deposit: number | null };
    agent: { eligible: boolean; due_date: string | null; deposit_percentage: number };
  } | null>(null);
  const selectedIsoDate = selectedDeparture?.isoDate;
  useEffect(() => {
    if (!tour.id || !selectedIsoDate) {
      setDepositOptions(null);
      return;
    }
    let active = true;
    publicApi
      .get(`/tours/${tour.id}/deposit-options`, { params: { travel_date: selectedIsoDate } })
      .then((res) => { if (active) setDepositOptions(res.data?.data ?? null); })
      .catch(() => { if (active) setDepositOptions(null); });
    return () => { active = false; };
  }, [tour.id, selectedIsoDate]);

  const depositOffer = (() => {
    if (!depositOptions || totalAmount <= 0) return null;
    if (agentBooking) return null;
    const c = depositOptions.customer;
    if (!c.eligible) return null;
    if (c.deposit_type === "percentage" && c.deposit_percentage) {
      return { percent: c.deposit_percentage, amount: Math.round((totalAmount * c.deposit_percentage) / 100), dueDate: c.due_date };
    }
    if (c.booking_deposit) {
      return { percent: null, amount: Math.min(totalAmount, c.booking_deposit), dueDate: c.due_date };
    }
    return null;
  })();
  const depositPercent = depositOffer?.percent ?? null;
  const depositDue = depositOffer?.amount ?? null;
  const agentReserveEligible = Boolean(
    agentBooking && depositOptions?.agent.eligible,
  );
  const agentReserveDueDate = agentBooking ? depositOptions?.agent.due_date ?? null : null;

  // Highlights: Dynamic only
  const highlightsList = useMemo(() => {
    if (tour.highlights && tour.highlights.length > 0) {
      return tour.highlights.map((h, idx) => ({
        title: h.title || h.text || `Highlight ${idx + 1}`,
        desc: h.description || "",
        img: h.image
          ? mediaUrl(h.image)
          : galleryItems[idx % Math.max(1, galleryItems.length)]?.url,
      }));
    }
    // If tour has no highlights array but has activities in itinerary, extract them dynamically
    if (tour.itineraries && tour.itineraries.length > 0) {
      const allActivities: { title: string; desc: string; img?: string }[] = [];
      tour.itineraries.forEach((it, iIdx) => {
        const split = splitList(it.activities);
        split.forEach((act) => {
          allActivities.push({
            title: act,
            desc: it.title ? `Featured on ${it.title}` : "",
            img: it.image
              ? mediaUrl(it.image)
              : galleryItems[iIdx % Math.max(1, galleryItems.length)]?.url,
          });
        });
      });
      if (allActivities.length > 0) {
        return allActivities.slice(0, 6);
      }
    }
    return [];
  }, [tour.highlights, tour.itineraries, galleryItems]);

  // Inclusions & Exclusions: 100% Dynamic
  const inclusionsList = useMemo(
    () => tour.inclusions || [],
    [tour.inclusions],
  );
  const exclusionsList = useMemo(
    () => tour.exclusions || [],
    [tour.exclusions],
  );

  // Itineraries: 100% Dynamic
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({});
  const itineraryDayRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const openItineraryDayKey = Object.keys(openDays).find((key) => openDays[key]);

  const toggleDay = (dayKey: string) => {
    // A true accordion keeps at most one itinerary day open. Clicking the
    // active day closes it; clicking another replaces the current selection.
    setOpenDays((prev) => (prev[dayKey] ? {} : { [dayKey]: true }));
  };

  useEffect(() => {
    if (!openItineraryDayKey) return;

    const frame = window.requestAnimationFrame(() => {
      itineraryDayRefs.current[openItineraryDayKey]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [openItineraryDayKey]);

  const itineraryList = useMemo(() => {
    if (tour.itineraries && tour.itineraries.length > 0) {
      return tour.itineraries.map((it, idx) => {
        const rawSummary = (
          it.short_description ||
          it.description ||
          ""
        ).trim();
        const candidateDetail = (
          it.long_description ||
          (!it.short_description ? it.description : "") ||
          ""
        ).trim();
        const detail =
          candidateDetail && candidateDetail !== rawSummary
            ? candidateDetail
            : "";
        // Skip the separate summary callout when the detail paragraph
        // already opens with that same sentence -- otherwise the exact same
        // line shows up twice in a row (once in the blue callout, again as
        // the first line of the detail box below it).
        const summary =
          detail && detail.toLowerCase().startsWith(rawSummary.toLowerCase())
            ? ""
            : rawSummary;
        const activities = splitList(it.activities);

        return {
          accordionKey: `${it.day || idx + 1}-${idx}`,
          day: it.day || idx + 1,
          title: it.title || `Day ${idx + 1}`,
          summary,
          detail,
          startPoint: it.location ? `${it.location}` : startLocation,
          transport: it.transport || "",
          travelTime: [it.travel_duration, it.travel_distance]
            .filter(Boolean)
            .join(" · "),
          startTime: it.start_time || "",
          endTime: it.end_time || "",
          meals: splitList(it.meals),
          accommodation: it.accommodation || "",
          activities,
          optionalActivities: splitList(it.optional_activities),
          importantNotes: it.important_notes || "",
          location: it.location || "",
          isFreeDay: it.day_type === "free_day",
          photos:
            it.images && it.images.length > 0
              ? it.images.map(mediaUrl)
              : it.image
                ? [mediaUrl(it.image)]
                : galleryItems.slice(0, 3).map((g) => g.url),
        };
      });
    }
    return [];
  }, [tour.itineraries, galleryItems, startLocation]);

  const hasOpenDay = Object.values(openDays).some(Boolean);

  const [copiedShare, setCopiedShare] = useState(false);
  const { isCompared, toggleCompare, compareCount } = useTravelStore();
  const [compareNotice, setCompareNotice] = useState<string | null>(null);

  // Enhance Your Tour state & data preparation
  const [enhancementTab, setEnhancementTab] = useState<string>("all");

  const allEnhancements = useMemo(() => {
    const list: {
      id: string;
      sourceId: number;
      kind: "accommodation" | "activity" | "extension";
      categoryGroup: "stays" | "experiences" | "dining" | "transport" | "other";
      categoryLabel: string;
      title: string;
      description?: string | null;
      price: number | null;
      childPrice?: number | null;
      currency: string;
      pricingMode?: string | null;
      image?: string | null;
    }[] = [];

    // Accommodation extras are not yet bookable end-to-end. Keep them out of
    // the selectable list until checkout supports them, rather than showing a
    // price that the booking service must reject.

    (tour.optional_activities || []).forEach((act) => {
      const cat = (act.category || "").toLowerCase();
      let group: "stays" | "experiences" | "dining" | "transport" | "other" = "experiences";
      let label = "Experience";

      if (["room_upgrade", "additional_night", "room", "accommodation"].includes(cat)) {
        group = "stays";
        label = cat === "additional_night" ? "Extra Night" : "Room Upgrade";
      } else if (["dining", "meal", "food", "lunch", "dinner", "breakfast"].includes(cat)) {
        group = "dining";
        label = cat === "dining" ? "Dining Upgrade" : "Dietary Option";
      } else if (["pickup", "transport", "transfer", "flight", "insurance"].includes(cat)) {
        group = "transport";
        label = cat === "pickup" ? "Airport Transfer" : cat === "insurance" ? "Travel Protection" : "Transport Extra";
      } else if (["extra_activity", "activity", "tour", "sightseeing", "excursion"].includes(cat)) {
        group = "experiences";
        label = "Curated Excursion";
      } else {
        group = "experiences";
        label = cat ? cat.replace(/_/g, " ") : "Optional Activity";
      }

      list.push({
        id: `act-${act.id}`,
        sourceId: act.id,
        kind: "activity",
        categoryGroup: group,
        categoryLabel: label,
        title: act.name,
        description: act.description,
        price: act.price,
        childPrice: act.child_price,
        currency: act.currency || tourCurrency,
        pricingMode: act.pricing_mode,
        image: act.image,
      });
    });

    (tour.extensions || []).forEach((ext) => {
      list.push({
        id: `ext-${ext.id}`,
        sourceId: ext.id,
        kind: "extension",
        categoryGroup: "experiences",
        categoryLabel: "Tour Extension",
        title: ext.title,
        description: ext.description,
        price: ext.price,
        currency: tourCurrency,
        image: ext.image,
      });
    });

    return list;
  }, [tour.optional_activities, tour.extensions, tourCurrency]);

  const enhancementTabs = useMemo(() => {
    if (allEnhancements.length <= 1) return [];
    const counts = {
      stays: allEnhancements.filter((x) => x.categoryGroup === "stays").length,
      experiences: allEnhancements.filter((x) => x.categoryGroup === "experiences").length,
      dining: allEnhancements.filter((x) => x.categoryGroup === "dining").length,
      transport: allEnhancements.filter((x) => x.categoryGroup === "transport").length,
    };

    const tabs: { id: string; label: string; count: number; icon: React.ElementType }[] = [
      { id: "all", label: "All Upgrades", count: allEnhancements.length, icon: Sparkles },
    ];
    if (counts.stays > 0) tabs.push({ id: "stays", label: "Stays & Rooms", count: counts.stays, icon: Hotel });
    if (counts.experiences > 0) tabs.push({ id: "experiences", label: "Activities & Excursions", count: counts.experiences, icon: Compass });
    if (counts.dining > 0) tabs.push({ id: "dining", label: "Dining & Meals", count: counts.dining, icon: Utensils });
    if (counts.transport > 0) tabs.push({ id: "transport", label: "Transport & Protection", count: counts.transport, icon: Car });

    return tabs.length > 2 ? tabs : [];
  }, [allEnhancements]);
  const selectedEnhancements = useMemo(
    () => allEnhancements.filter((item) => selectedEnhancementIds.includes(item.id)),
    [allEnhancements, selectedEnhancementIds],
  );
  const selectedEnhancementTotal = useMemo(
    () => selectedEnhancements.reduce((total, item) => {
      const adultAmount = (item.price ?? 0) * (item.pricingMode === "flat" ? 1 : adults);
      const childAmount = (item.childPrice ?? 0) * children;
      return total + adultAmount + childAmount;
    }, 0),
    [selectedEnhancements, adults, children],
  );

  const visibleEnhancements = useMemo(() => {
    if (enhancementTab === "all") return allEnhancements;
    return allEnhancements.filter((item) => item.categoryGroup === enhancementTab);
  }, [allEnhancements, enhancementTab]);

  const travelItem: TravelItem = useMemo(
    () => ({
      id: tour.id,
      title: tour.title,
      place:
        [tour.city_name, tour.country_name].filter(Boolean).join(", ") ||
        "Worldwide",
      image: galleryItems[0]?.url || "",
      price: tour.price_start_per_person,
      currency: tour.currency || "USD",
      duration: durationLabel || "",
      href:
        typeof window !== "undefined"
          ? window.location.pathname
          : `/tours/${tour.slug || tour.id}`,
    }),
    [
      tour.id,
      tour.title,
      tour.city_name,
      tour.country_name,
      galleryItems,
      tour.price_start_per_person,
      tour.currency,
      durationLabel,
      tour.slug,
    ],
  );

  const compared = isCompared(tour.id);

  const handleCompareToggle = () => {
    const res = toggleCompare(travelItem);
    if (res.limitReached) {
      setCompareNotice(`Compare limit reached (max ${MAX_COMPARE_ITEMS} tours)`);
      setTimeout(() => setCompareNotice(null), 3000);
    } else if (res.added) {
      setCompareNotice("Added to comparison!");
      setTimeout(() => setCompareNotice(null), 2500);
    } else {
      setCompareNotice("Removed from comparison");
      setTimeout(() => setCompareNotice(null), 2000);
    }
  };


  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  const handleBookNow = (
    agentAction?: "reserve" | "full",
  ) => {
    if (!meetsMinimumParty) return;
    const chosen = monthGroups
      .flatMap((month) => month.dates)
      .find((date) => date.id === selectedDateId);
    const chosenDate = chosen?.isoDate || toIsoDate(chosen?.date);
    if (!chosenDate) return;
    onBook({
      travelDate: chosenDate,
      adults,
      children,
      agentAction,
      addOns: allEnhancements
        .filter((item) => selectedEnhancementIds.includes(item.id))
        .map((item) => ({ kind: item.kind, id: item.sourceId })),
    });
  };

  const scrollToBooking = () => {
    const widget = document.getElementById("booking-widget");
    if (widget) {
      widget.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <main className="min-h-screen bg-[#eff5fb] pb-28 pt-3 text-slate-900 font-sans antialiased">
      {modal}

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && lightboxMedia.length > 0 && (
        <LightboxModal
          media={lightboxMedia}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxOpen(false)}
        />
      )}
      {routeMapOpen && tour.map_image && (
        <LightboxModal
          title="Route map"
          media={[{ kind: "photo", url: mediaUrl(tour.map_image), title: "Route map" }]}
          initialIndex={0}
          onClose={() => {
            setRouteMapOpen(false);
            routeMapButtonRef.current?.focus();
          }}
        />
      )}
      {itineraryPreviewOpen && (
        <ItineraryPdfPreview
          previewUrl={itineraryPreviewUrl}
          fallbackUrl={itineraryFallbackUrl}
          onClose={() => setItineraryPreviewOpen(false)}
        />
      )}

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
        {/* ── 1. BREADCRUMBS & TOP ACTIONS ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
          <nav className="flex flex-wrap items-center gap-2 text-slate-500 font-medium">
            <Link href="/" className="hover:text-blue-600 transition">
              Home
            </Link>
            <span className="text-slate-300">/</span>
            <Link href="/tours" className="hover:text-blue-600 transition">
              Tours
            </Link>
            {destination && (
              <>
                <span className="text-slate-300">/</span>
                <Link
                  href={countryToursUrl}
                  className="hover:text-blue-600 transition flex items-center gap-1 font-semibold text-slate-700"
                >
                  {countryFlag && <span>{countryFlag}</span>}
                  <span>{destination}</span>
                </Link>
              </>
            )}
            <span className="text-slate-300">/</span>
            <span className="text-slate-900 font-semibold truncate max-w-[280px] sm:max-w-md">
              {title}
            </span>
          </nav>

          <div className="flex items-center gap-2 relative">
            {/* Compare Notification Toast */}
            {compareNotice && (
              <div className="absolute right-0 top-10 z-50 rounded-xl bg-slate-900/95 backdrop-blur-md px-3 py-1.5 text-[11px] font-semibold text-white shadow-xl flex items-center gap-2 animate-fade-in border border-white/10 whitespace-nowrap">
                <span>{compareNotice}</span>
                {compareCount > 0 && (
                  <Link
                    href="/compare"
                    className="underline text-amber-300 hover:text-amber-200 font-bold"
                  >
                    View ({compareCount})
                  </Link>
                )}
              </div>
            )}

            {/* Compare Button */}
            <button
              type="button"
              onClick={handleCompareToggle}
              aria-label={
                compared
                  ? "Remove from tour comparison"
                  : "Add to tour comparison"
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer shadow-2xs ${
                compared
                  ? "border-blue-400 bg-blue-50 text-blue-700 font-bold shadow-xs"
                  : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50/40"
              }`}
            >
              <ArrowLeftRight
                size={14}
                className={
                  compared ? "text-blue-600 stroke-[2.5]" : "text-slate-500"
                }
              />
              <span>{compared ? "Compared" : "Compare"}</span>
              {compareCount > 0 && (
                <Link
                  href="/compare"
                  onClick={(e) => e.stopPropagation()}
                  className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[9px] font-semibold text-white hover:bg-blue-700 transition"
                  title="View comparison page"
                >
                  {compareCount}
                </Link>
              )}
            </button>

            {/* Share Button */}
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 shadow-2xs transition cursor-pointer"
            >
              {copiedShare ? (
                <>
                  <CheckCheck size={14} className="text-emerald-600" />
                  <span className="text-emerald-600">Copied!</span>
                </>
              ) : (
                <>
                  <Share2 size={14} className="text-slate-500" />
                  <span>Share</span>
                </>
              )}
            </button>

            {/* Save / Wishlist Button */}
            <button
              type="button"
              onClick={onWishlist}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer shadow-2xs ${
                wishlisted
                  ? "border-red-200 bg-red-50 text-red-600 font-bold"
                  : "border-slate-200 bg-white text-slate-700 hover:border-red-200 hover:text-red-600"
              }`}
            >
              <Heart
                size={14}
                className={wishlisted ? "fill-current text-red-600" : ""}
              />
              <span>{wishlisted ? "Saved" : "Save"}</span>
            </button>
          </div>
        </div>

        {/* ── 2. TOUR TITLE & REAL BADGES ── */}
        <section className="mt-2 rounded-[28px] border border-slate-100 bg-white px-5 py-6 shadow-[0_16px_45px_-30px_rgba(15,36,57,0.35)] sm:px-8 sm:py-8">
          <div className="flex flex-wrap items-center gap-2">
            {hasSpecialOffer && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ef6242] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm sm:text-sm">
                <Flame size={15} className="fill-white shrink-0" />
                {hasFixedDiscount ? "Offer available – " : "Offers Applied – "}
                {todaysSpecialOfferLabel}
              </span>
            )}
            {tour.category_name && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-bold text-blue-700 uppercase tracking-wider">
                <Sparkles size={14} className="text-blue-600 shrink-0" />
                {tour.category_name}
              </span>
            )}
            {countryFlag && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700">
                <span className="text-sm shrink-0">{countryFlag}</span>
                <span>{destination}</span>
              </span>
            )}
            {realDates.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800">
                <Ticket size={14} className="text-amber-600 shrink-0" />
                {realDates.length} Bookable Departures
              </span>
            )}
          </div>

          <h1 className="mt-3 text-3xl font-extrabold tracking-tight leading-tight text-pub-primary sm:text-4xl md:text-5xl">
            {title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-y-2 gap-x-5 text-sm sm:text-base text-slate-600">
            {durationLabel && (
              <div className="flex items-center gap-2 font-extrabold text-pub-primary">
                <Clock size={18} className="text-pub-primary shrink-0" />
                <span>{durationLabel}</span>
              </div>
            )}
            {tour.rating_average != null && tour.rating_average > 0 ? (
              <div className="flex items-center gap-2 text-amber-500 font-bold">
                <Star size={18} className="fill-amber-400 text-amber-400 shrink-0" />
                <span className="text-pub-primary font-extrabold">
                  {tour.rating_average}
                </span>
                {tour.rating_count ? (
                  <span className="text-slate-400 font-normal">
                    ({tour.rating_count} reviews)
                  </span>
                ) : null}
              </div>
            ) : null}
            {routeSummary && (
              <div className="flex items-center gap-2 font-semibold text-slate-700">
                <MapPin size={18} className="text-pub-primary shrink-0" />
                <span>{routeSummary}</span>
              </div>
            )}
            {false && tour.cancellation_policy &&
              tour.cancellation_policy.length > 0 && (
                <div className="flex items-center gap-2 font-medium text-emerald-600">
                  <Check size={16} className="stroke-[3] shrink-0" />
                  <span>Cancellation policy available</span>
                </div>
              )}
          </div>

          {tour.short_description && (
            <TextParagraphs
              text={tour.short_description}
              className="mt-5 max-w-6xl text-[15px] leading-7 text-slate-700 sm:text-base sm:leading-7"
            />
          )}

          {(tour.brochure_pdf || tour.itineraries?.length > 0) && (
            <div className="mt-6 flex max-w-4xl flex-wrap items-center gap-3 rounded-2xl border border-blue-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 sm:px-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#173f70] shadow-sm"><FileText size={16} /></span>
              <span className="mr-auto">View the supplier-provided itinerary and trip notes.</span>
              <button type="button" onClick={() => setItineraryPreviewOpen(true)} className="font-bold text-blue-700 underline">Open itinerary</button>
            </div>
          )}
        </section>

        {/* ── 3. DYNAMIC TOUR MEDIA GALLERY (Unified 5-Item Mosaic Layout) ── */}
        {mosaicItems.length > 0 && (
        <section className="mt-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 h-[340px] sm:h-[420px] md:h-[460px]">
            {/* Slot 1: Large Feature Media (Spans 2 columns on desktop) */}
            <button
              type="button"
              onClick={() => openLightbox(0)}
              onPointerEnter={mosaicItems[0].kind === "youtube" ? prepareTourVideo : undefined}
              onFocus={mosaicItems[0].kind === "youtube" ? prepareTourVideo : undefined}
              aria-label={`Open ${mosaicItems[0].kind === "youtube" ? "video" : "photo"}: ${mosaicItems[0].title || title}`}
              className="group relative md:col-span-2 h-full overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-900 cursor-pointer shadow-sm text-left"
            >
              <MarketingImage
                src={mosaicItems[0].url}
                alt={mosaicItems[0].title || title}
                fill
                priority
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              {mosaicItems[0].kind === "youtube" && (
                <span className="absolute inset-0 flex items-center justify-center text-white">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-slate-950 shadow-xl transition group-hover:scale-105">
                    <Play size={28} fill="currentColor" />
                  </span>
                  <span className="sr-only">Play tour video</span>
                </span>
              )}
              <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6">
                <p className="text-base sm:text-xl font-bold text-white line-clamp-1 drop-shadow-md">
                  {mosaicItems[0].kind === "youtube" ? "Tour video" : title}
                </p>
              </div>
            </button>

            {/* Slots 2 to 5: 2x2 Grid on desktop */}
            <div className="hidden md:grid md:col-span-2 grid-cols-2 gap-2.5 h-full">
              {mosaicItems.slice(1, 5).map((item, idx) => {
                const actualIndex = idx + 1;
                const isLast = idx === 3;
                return (
                  <div
                    key={idx}
                    onClick={() => openLightbox(actualIndex)}
                    className="group relative h-full overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-100 cursor-pointer shadow-2xs"
                  >
                    <MarketingImage
                      src={item.url}
                      alt={item.title || `Tour photo ${actualIndex}`}
                      fill
                      sizes="25vw"
                      className="object-cover transition duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                    {item.kind === "youtube" && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openLightbox(actualIndex);
                        }}
                        onPointerEnter={prepareTourVideo}
                        onFocus={prepareTourVideo}
                        aria-label={`Play ${item.title || "tour video"}`}
                        className="absolute inset-0 z-10 flex items-center justify-center bg-black/25 text-white transition hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-slate-950 shadow-lg">
                          <Play size={21} fill="currentColor" />
                        </span>
                      </button>
                    )}

                    {isLast && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openLightbox(0);
                        }}
                        className="absolute inset-0 flex items-center justify-center bg-black/45 hover:bg-black/55 backdrop-blur-xs transition text-white font-bold text-xs sm:text-sm gap-2 cursor-pointer"
                      >
                        <Camera size={18} />
                        <span>
                          View All {mosaicItems.length} {youtubeVideoId ? "Media" : "Photos"}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* View all media button on mobile */}
          <div className="mt-2.5 flex justify-end md:hidden">
            <button
              type="button"
              onClick={() => openLightbox(0)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-sm cursor-pointer"
            >
              <Camera size={14} />
              <span>View All {mosaicItems.length} {youtubeVideoId ? "Media" : "Photos"}</span>
            </button>
          </div>
        </section>
        )}

        {/* ── 4. DYNAMIC PRICE HIGHLIGHT BANNER ── */}
        <section className="mt-6 rounded-2xl bg-gradient-to-r from-[#0B1F3A] via-[#102A4E] to-[#1E3A8A] p-5 sm:p-6 text-white shadow-xl relative overflow-hidden border border-blue-900/50">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-500/15 blur-3xl pointer-events-none" />
          <div className="absolute right-32 -bottom-20 h-48 w-48 rounded-full bg-amber-500/10 blur-2xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            {/* Left: Dynamic Price Breakdown */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                {hasSpecialOffer && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-slate-950 uppercase tracking-wider shadow-sm">
                    <Flame size={14} className="fill-slate-950" />
                    {hasFixedDiscount ? "Offer available – " : "Offers Applied – "}
                    {todaysSpecialOfferLabel}
                  </span>
                )}
                {pricingRows.length > 1 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur-md">
                    <BadgePercent size={14} className="text-amber-300" />
                    {startingTierLabel ? `Lowest Price for ${startingTierLabel}` : "Lowest Price"}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3 pt-1">
                <span className="text-xs uppercase font-bold tracking-wider text-blue-200">
                  Starting from
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                    {format(startingUnitPrice, tourCurrency)}
                  </span>
                  <span className="text-xs sm:text-sm font-medium text-blue-200">
                    / person
                  </span>
                </div>
                {hasStartingPromotion && (
                  <span className="text-base sm:text-lg text-slate-400 line-through font-semibold">
                    {format(startingComparisonPrice, tourCurrency)}
                  </span>
                )}
                {hasStartingPromotion ? (
                  <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-xs font-bold text-emerald-300">
                    Save {format(startingDiscountSaving, tourCurrency)} per person
                  </span>
                ) : groupDiscount > 0 && (
                  <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-xs font-bold text-emerald-300">
                    Save {format(groupDiscount, tourCurrency)} for your party
                  </span>
                )}
              </div>

              {/* Highlights from Real Data */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-blue-100 font-medium">
                {cheapestRow?.child_price_per_person != null && (
                  <span className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 stroke-[3]" />
                    <span>
                      <b>Child Rate{startingTierLabel ? ` (${startingTierLabel})` : ""}:</b>{" "}
                      {format(startingChildUnitPrice, tourCurrency)}{" "}
                      / child
                    </span>
                  </span>
                )}
                {agentBooking && agentReserveEligible ? (
                  <span className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 stroke-[3]" />
                    <span>
                      <b>Reserve Now, Pay Later:</b> Full payment is due
                      {agentReserveDueDate ? ` by ${new Date(`${agentReserveDueDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.` : " before the booking cutoff."}
                    </span>
                  </span>
                ) : depositDue != null && (
                  <span className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 stroke-[3]" />
                    <span>
                      <b>Secure with a Deposit:</b>{" "}
                      {depositPercent != null ? `${depositPercent}%` : ""} (
                      {format(depositDue, tourCurrency)})
                    </span>
                  </span>
                )}
                {tour.min_advance_booking_days != null && (
                  <span className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 stroke-[3]" />
                    <span>
                      Book at least {tour.min_advance_booking_days} days before
                      departure
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Right: CTA */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 shrink-0">
              <button
                type="button"
                onClick={scrollToBooking}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-pub-accent hover:bg-[#cf4b24] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition active:scale-[0.99] cursor-pointer"
              >
                <span>Check Availability &amp; Book</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>

        {/* ── 5. MAIN 2-COLUMN SECTION (DYNAMIC CONTENT + STICKY BOOKING WIDGET) ── */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_460px] xl:grid-cols-[minmax(0,1fr)_520px] xl:gap-8">
          {/* ── LEFT COLUMN ── */}
          <div className="space-y-10 min-w-0">
            {/* A. OVERVIEW SECTION */}
            <div id="overview" className="space-y-3.5 rounded-[28px] border border-slate-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(15,36,57,0.4)] sm:p-7">
              <div className="flex items-center gap-3 pb-1">
                <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                  <Compass size={22} className="text-pub-primary" />
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-pub-primary">
                  Tour Overview
                </h2>
                {tour.overview?.tour_type && (
                  <span className="rounded-full border border-pub-primary/20 bg-pub-primary/5 px-3 py-1 text-xs font-bold text-pub-primary">
                    {tour.overview.tour_type}
                  </span>
                )}
              </div>

              {tour.subtitle && (
                <p className="text-base sm:text-lg font-semibold text-black leading-relaxed">
                  {tour.subtitle}
                </p>
              )}

              {tour.long_description &&
                (overviewCanCollapse && !overviewExpanded ? (
                  <p className="overflow-hidden text-[15px] font-normal leading-7 text-slate-800 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:4] sm:text-base">
                    {overviewPreviewText}
                  </p>
                ) : (
                  <TextParagraphs
                    text={tour.long_description}
                    className="text-[15px] font-normal leading-7 text-slate-800 sm:text-base"
                  />
                ))}

              {(!overviewCanCollapse || overviewExpanded) && tour.overview?.why_choose_this_tour && (
                <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Sparkles size={15} className="text-blue-600" />
                    <p className="text-sm sm:text-base font-bold text-black">
                      Why Choose This Tour
                    </p>
                  </div>
                  <TextParagraphs
                    text={tour.overview.why_choose_this_tour}
                    className="text-[15px] font-normal leading-7 text-slate-800 sm:text-base"
                  />
                </div>
              )}

              {(!overviewCanCollapse || overviewExpanded) && tour.overview?.ideal_for && (
                <div className="mt-3 flex items-start gap-2">
                  <Users size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                  <p className="text-[15px] sm:text-base leading-relaxed text-black">
                    <span className="font-bold text-black">Ideal for: </span>
                    {tour.overview.ideal_for}
                  </p>
                </div>
              )}

              {(!overviewCanCollapse || overviewExpanded) && (tour.overview?.transportation_summary ||
                tour.overview?.accommodation_summary) && (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                  {tour.overview?.transportation_summary && (
                    <div className="flex items-start gap-2">
                      <Bus size={15} className="mt-0.5 shrink-0 text-violet-600" />
                      <div>
                        <p className="text-xs font-bold text-black uppercase tracking-wider">
                          Transportation
                        </p>
                        <p className="text-sm leading-relaxed text-black mt-0.5 font-normal">
                          {tour.overview.transportation_summary}
                        </p>
                      </div>
                    </div>
                  )}
                  {tour.overview?.accommodation_summary && (
                    <div className="flex items-start gap-2">
                      <Hotel size={15} className="mt-0.5 shrink-0 text-amber-600" />
                      <div>
                        <p className="text-xs font-bold text-black uppercase tracking-wider">
                          Accommodation
                        </p>
                        <p className="text-sm leading-relaxed text-black mt-0.5 font-normal">
                          {tour.overview.accommodation_summary}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Download Brochure & Map links */}
              {(!overviewCanCollapse || overviewExpanded) && (tour.map_image || tour.tour_video_url) && (
                <div className="mt-5 flex flex-wrap gap-2.5 pt-4 border-t border-slate-100">
                  {tour.map_image && (
                    <button
                      ref={routeMapButtonRef}
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setRouteMapOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition"
                    >
                      <MapIcon size={14} />
                      <span>View Route Map</span>
                    </button>
                  )}
                </div>
              )}

              {overviewCanCollapse && (
                <button
                  type="button"
                  aria-expanded={overviewExpanded}
                  onClick={() => setOverviewExpanded((expanded) => !expanded)}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-lg px-1 py-2 text-sm font-bold text-pub-primary transition hover:text-[#cf4b24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-primary"
                >
                  <span>{overviewExpanded ? "Show less" : "Read full overview"}</span>
                  {overviewExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              )}
            </div>

            {/* ── TRAVEL ESSENTIALS / KEY FACTS (Moved directly after Tour Overview) ── */}
            {(groupSizeLabel || vehicleStyle || guideStyle || tour.overview?.tour_type || tourPace || physicalRating || tour.tour_language) && (
              <section id="tour-style" className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_20px_55px_-30px_rgba(15,36,57,0.12)]">
                {/* Section Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-6">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B2A52] to-[#155C9D] text-white shadow-md shadow-blue-950/20">
                      <Gauge size={22} className="stroke-[2.2]" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className="text-xl sm:text-2xl font-black text-[#0B2A52] tracking-tight">
                          Tour Style
                        </h2>
                        {tour.overview?.tour_type && (
                          <span className="rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-0.5 text-xs font-black text-[#0B2A52]">
                            {tour.overview.tour_type}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 font-medium">
                        Everything you need to know about pace, vehicle standards, and physical ratings
                      </p>
                    </div>
                  </div>
                  <Link
                    href={destinationUrl(destination)}
                    className="group inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-slate-50/70 px-4 py-2 text-xs font-black text-[#0B2A52] transition-all hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 shadow-2xs"
                  >
                    <span>Explore other {destination} tours</span>
                    <ArrowRight size={13} className="text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-600" />
                  </Link>
                </div>

                {/* Modern Fact Cards Grid */}
                <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  {groupSizeLabel && (
                    <StyleFact
                      icon={<Users size={19} />}
                      label="Group & vehicle capacity"
                      value={groupSizeLabel}
                    />
                  )}
                  {vehicleStyle && (
                    <StyleFact
                      icon={<Car size={19} />}
                      label="Transport / vehicle"
                      value={vehicleStyle}
                    />
                  )}
                  {tourPace && (
                    <StyleFact
                      icon={<Gauge size={19} />}
                      label="Travel style"
                      value={tourPace}
                    />
                  )}
                  {(guideStyle || tour.tour_language) && (
                    <StyleFact
                      icon={<User size={19} />}
                      label="Guiding style"
                      value={guideStyle || `Guided in ${tour.tour_language}`}
                    />
                  )}
                </div>

                {/* Rating Guides Grid */}
                {(tourPace || physicalRating) && (
                  <div className="mt-5 grid gap-4.5 sm:grid-cols-2">
                    {tourPace && <RatingGuide title="Tour pace" value={tourPace} steps={["Relaxed", "Medium", "Fast"]} />}
                    {physicalRating && <RatingGuide title="Physical rating" value={physicalRating} steps={["Relaxed", "Easy", "Moderate", "Serious"]} multi />}
                  </div>
                )}

              </section>
            )}

            {(durationLabel ||
              tour.max_group_size ||
              tour.min_booking_size ||
              tour.overview?.group_size ||
              startLocation ||
              finishLocation ||
              tour.overview?.meal_summary ||
              (tour.itineraries && tour.itineraries.some((it) => it.meals)) ||
              tour.overview?.best_season ||
              tour.suitable_age_range) && (
              <div id="key-facts" className="space-y-5 rounded-[28px] border border-slate-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(15,36,57,0.4)] sm:p-7">
                <div className="flex items-center gap-3 mb-1">
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                    <Clock size={22} className="text-pub-primary" />
                  </span>
                  <div>
                    <h3 className="text-xl sm:text-2xl font-bold text-pub-primary">
                      Travel Essentials
                    </h3>
                    <span className="text-xs text-slate-500">Practical details for planning your trip</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-x-10 gap-y-1 sm:grid-cols-2">
                  {durationLabel && (
                    <div className="group flex items-center gap-3 border-b border-slate-100 py-3.5 transition-colors hover:bg-slate-50/70">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                        <Clock size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Duration
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {durationLabel}
                        </p>
                      </div>
                    </div>
                  )}

                  {false && (tour.max_group_size ||
                    tour.min_booking_size ||
                    tour.overview?.group_size) && (
                    <div className="group flex items-center gap-3 border-b border-slate-100 py-3.5 transition-colors hover:bg-slate-50/70">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <Users size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Group Size
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {tour.min_booking_size && tour.max_group_size
                            ? `${tour.min_booking_size}–${tour.max_group_size} Guests`
                            : tour.max_group_size
                              ? `Up to ${tour.max_group_size} Guests`
                              : tour.overview?.group_size}
                        </p>
                      </div>
                    </div>
                  )}

                  {(startLocation || finishLocation) && (
                    <div className="group flex items-center gap-3 border-b border-slate-100 py-3.5 transition-colors hover:bg-slate-50/70">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                        <Car size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Start / Finish
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {routeSummary}
                        </p>
                      </div>
                    </div>
                  )}

                  {(tour.overview?.meal_summary ||
                    (tour.itineraries &&
                      tour.itineraries.some((it) => it.meals))) && (
                    <div className="group flex items-center gap-3 border-b border-slate-100 py-3.5 transition-colors hover:bg-slate-50/70">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                        <Utensils size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Meals
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {tour.overview?.meal_summary ||
                            `${(tour.itineraries ?? []).filter((it) => it.meals).length} of ${(tour.itineraries ?? []).length} days include meals`}
                        </p>
                      </div>
                    </div>
                  )}

                  {tour.overview?.best_season && (
                    <div className="group flex items-center gap-3 border-b border-slate-100 py-3.5 transition-colors hover:bg-slate-50/70">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                        <Sun size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Best Season
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {tour.overview.best_season}
                        </p>
                      </div>
                    </div>
                  )}

                  {tour.suitable_age_range && (
                    <div className="group flex items-center gap-3 border-b border-slate-100 py-3.5 transition-colors hover:bg-slate-50/70">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                        <Ticket size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Age Range
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {tour.suitable_age_range}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* B. TOUR HIGHLIGHTS (Rendered dynamically if present) */}
            <div id="highlights" className="space-y-4 rounded-[28px] border border-slate-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(15,36,57,0.4)] sm:p-7">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                      <Star size={22} className="text-pub-primary" />
                    </span>
                    <h3 className="text-xl sm:text-2xl font-bold text-pub-primary">
                      Tour Highlights
                    </h3>
                  </div>
                  <span className="rounded-full border border-pub-primary/20 bg-pub-primary/5 px-3 py-1 text-xs font-bold text-pub-primary">
                    {highlightsList.length} Highlights
                  </span>
                </div>

                {highlightsList.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {highlightsList.map((h, i) => (
                    <div
                      key={i}
                      className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md"
                    >
                      {h.img && (
                        <div className="relative h-32 w-full overflow-hidden bg-slate-100">
                          <MarketingImage
                            src={h.img}
                            alt={h.title}
                            fill
                            sizes="(min-width: 640px) 50vw, 100vw"
                            className="object-cover transition duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                          <span className="absolute top-2.5 left-2.5 rounded-md bg-black/60 backdrop-blur-xs px-2 py-0.5 text-[10px] font-bold text-white">
                            Highlight #{i + 1}
                          </span>
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="text-base font-bold text-black leading-snug">
                            {h.title}
                          </h4>
                          {h.desc && (
                            <p className="mt-1 text-sm text-black leading-relaxed line-clamp-3 font-normal">
                              {h.desc}
                            </p>
                          )}
                        </div>
                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center text-[11px] font-semibold text-blue-600">
                          <Check
                            size={12}
                            className="mr-1 text-emerald-600 stroke-[3]"
                          />
                          <span>Included in Experience</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-7 text-center text-sm text-slate-500">
                    Tour highlights are being prepared. Check the itinerary below for the day-by-day experience.
                  </div>
                )}
            </div>

            {/* C. DETAILED ITINERARY TIMELINE */}
            <div id="itinerary" className="space-y-4 rounded-[28px] border border-slate-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(15,36,57,0.4)] sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                      <MapIcon size={22} className="text-pub-primary" />
                    </span>
                    <div>
                      <h3 className="text-xl sm:text-2xl font-bold text-pub-primary">
                        Itinerary Timeline
                      </h3>
                      {durationLabel && (
                        <p className="text-xs text-slate-500">
                          {durationLabel}
                        </p>
                      )}
                    </div>
                  </div>

                  {hasOpenDay && <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOpenDays({})}
                      className="text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
                    >
                      Collapse All
                    </button>

                  </div>}
                </div>

                {itineraryList.length > 0 ? (
                <div className="space-y-3 sm:space-y-4">
                  {itineraryList.map((day) => {
                    const isOpen = Boolean(openDays[day.accordionKey]);
                    const overviewText = day.summary || day.detail;
                    const hasDistinctDetail = Boolean(day.detail && day.detail !== overviewText);

                    return (
                      <div
                        key={day.accordionKey}
                        ref={(element) => {
                          itineraryDayRefs.current[day.accordionKey] = element;
                        }}
                        className="scroll-mt-44 overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300"
                      >
                        <button
                          type="button"
                          onClick={() => toggleDay(day.accordionKey)}
                          aria-expanded={isOpen}
                          aria-controls={`itinerary-day-${day.accordionKey}`}
                          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-slate-50/70 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div>
                              <span className="block text-base font-black uppercase tracking-wider text-blue-600 sm:text-lg">
                                Day {String(day.day).padStart(2, "0")}
                              </span>
                              <span className="mt-0.5 block text-base font-bold text-slate-900 sm:text-lg">
                                {day.title}
                              </span>
                              {day.isFreeDay && (
                                <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-700">
                                  Free day
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition shrink-0">
                            {isOpen ? (
                              <ChevronUp size={16} />
                            ) : (
                              <ChevronDown size={16} />
                            )}
                          </span>
                        </button>

                        {isOpen && (
                          <div id={`itinerary-day-${day.accordionKey}`} className="border-t border-slate-100 bg-white p-5 space-y-4">
                            {overviewText &&
                              (overviewText.length > 160 ? (
                                // Long-form content with no separate short
                                // highlight (e.g. no short_description was
                                // set) -- the compact blue callout below is
                                // meant for a one-line highlight, not a full
                                // multi-sentence paragraph, so this uses the
                                // same plain card treatment as the detail
                                // box instead.
                                <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
                                  <p className="text-xs font-bold uppercase tracking-wider text-black flex items-center gap-1.5 mb-2.5">
                                    <MapIcon size={14} className="text-blue-500" />
                                    Day Overview
                                  </p>
                                  <TextParagraphs
                                    text={overviewText}
                                    className="text-[15px] font-normal leading-7 text-slate-800 sm:text-base"
                                  />
                                </div>
                              ) : (
                                <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-4">
                                  <p className="text-[15px] sm:text-base font-medium text-black flex items-start gap-2 leading-relaxed">
                                    <Sparkles
                                      size={16}
                                      className="text-blue-600 shrink-0 mt-0.5"
                                    />
                                    <span>{overviewText}</span>
                                  </p>
                                </div>
                              ))}

                            {hasDistinctDetail && (
                              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-black">Day details</p>
                                <TextParagraphs
                                  text={day.detail}
                                  className="text-[15px] font-normal leading-7 text-slate-800 sm:text-base"
                                />
                              </div>
                            )}


                            {/* Quick Facts Strip: Start, Timings, Transport (only if present) */}
                            {(day.startPoint ||
                              (day.startTime && day.endTime) ||
                              day.transport ||
                              day.travelTime) && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                {day.startPoint && (
                                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 flex items-start gap-2.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                      <MapPin size={14} />
                                    </span>
                                    <div>
                                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        Meeting Point
                                      </p>
                                      <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                                        {day.startPoint}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {(day.startTime || day.endTime) && (
                                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 flex items-start gap-2.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                      <Clock size={14} />
                                    </span>
                                    <div>
                                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        Timings
                                      </p>
                                      <p className="text-xs font-semibold text-slate-800 mt-0.5">
                                        {[day.startTime, day.endTime]
                                          .filter(Boolean)
                                          .join(" – ")}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {day.transport && (
                                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 flex items-start gap-2.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                      <Bus size={14} />
                                    </span>
                                    <div>
                                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        Transport
                                      </p>
                                      <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                                        {day.transport}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {day.travelTime && (
                                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 flex items-start gap-2.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                                      <ArrowLeftRight size={14} />
                                    </span>
                                    <div>
                                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Travel</p>
                                      <p className="mt-0.5 text-xs font-semibold text-slate-800">{day.travelTime}</p>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Key Stops List */}
                            {day.activities.length > 0 && (
                              <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                                <p className="text-xs font-bold uppercase tracking-wider text-black mb-3">
                                  Included Activities &amp; Stops:
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm sm:text-[15px]">
                                  {day.activities.map((act, aIdx) => (
                                    <div
                                      key={aIdx}
                                      className="flex items-start gap-2 text-black font-medium"
                                    >
                                      <Check
                                        size={15}
                                        className="mt-0.5 shrink-0 text-emerald-600 stroke-[3]"
                                      />
                                      <span>{act}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {(day.meals.length > 0 || day.accommodation) && (
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {day.meals.length > 0 && (
                                  <div className="rounded-xl border border-rose-100 bg-rose-50/40 p-4">
                                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-rose-800">Meals included</p>
                                    <p className="text-sm leading-6 text-slate-700">{day.meals.join(", ")}</p>
                                  </div>
                                )}
                                {day.accommodation && (
                                  <div className="rounded-xl border border-amber-100 bg-amber-50/40 p-4">
                                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-800">Accommodation</p>
                                    <p className="text-sm leading-6 text-slate-700">{day.accommodation}</p>
                                  </div>
                                )}
                              </div>
                            )}

                            {day.optionalActivities.length > 0 && (
                              <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-4">
                                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-violet-800">Optional activities</p>
                                <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 sm:text-[15px]">
                                  {day.optionalActivities.map((activity, activityIndex) => (
                                    <div key={activityIndex} className="flex items-start gap-2 font-medium text-slate-800">
                                      <Sparkles size={15} className="mt-0.5 shrink-0 text-violet-600" />
                                      <span>{activity}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {day.importantNotes && (
                              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">Important notes</p>
                                <TextParagraphs text={day.importantNotes} className="text-sm leading-6 text-slate-700" />
                              </div>
                            )}

                            {/* Day Photos Grid */}
                            {day.photos.length > 0 && (
                              <div className="grid grid-cols-3 gap-2.5 pt-1">
                                {day.photos.slice(0, 3).map((pUrl, pIdx) => (
                                  <div
                                    key={pIdx}
                                    onClick={() => openLightbox(
                                      pIdx,
                                      day.photos.map((url) => ({
                                        url,
                                        title: day.title,
                                        caption: day.summary || undefined,
                                      })),
                                    )}
                                    className="relative h-24 sm:h-32 overflow-hidden rounded-xl bg-slate-100 cursor-pointer group shadow-2xs"
                                  >
                                    <MarketingImage
                                      src={pUrl}
                                      alt=""
                                      fill
                                      sizes="33vw"
                                      className="object-cover transition duration-300 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition" />
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Free day: optional partner experiences, only
                                on days an admin flagged as free/leisure
                                (day_type = free_day) - never guessed from
                                the text. Not part of this tour's booking. */}
                            {day.isFreeDay && (
                              <ExternalExperiencesSection
                                placement="show_on_itinerary"
                                source="free-day"
                                variant="compact"
                                limit={3}
                                location={day.location || undefined}
                                country={tour.country_name || undefined}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-7 text-center">
                    <MapIcon size={22} className="mx-auto mb-2 text-blue-500" />
                    <p className="text-sm font-semibold text-slate-700">Detailed itinerary coming soon</p>
                    <p className="mt-1 text-xs text-slate-500">The tour operator has not added day-by-day details yet.</p>
                  </div>
                )}
            </div>

            {/* D. WHAT'S INCLUDED & NOT INCLUDED (Rendered if either exists) */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0 || (tour.cancellation_policy && tour.cancellation_policy.length > 0)) && (
              <section id="policies" className="space-y-5 rounded-[28px] border border-slate-100 bg-white p-5 shadow-[0_14px_40px_-32px_rgba(15,36,57,0.4)] sm:p-7">
                <div className="flex items-center gap-3 mb-2">
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                    <Box size={22} className="text-pub-primary" />
                  </span>
                  <div>
                    <h3 className="text-xl sm:text-2xl font-bold text-pub-primary">
                      Before You Book
                    </h3>
                    <p className="text-xs text-slate-500">
                      Cancellation terms and package details for this tour
                    </p>
                  </div>
                </div>

                <div id="inclusions" className="grid items-start grid-cols-1 gap-4 pt-1 md:grid-cols-2">
                  {/* INCLUSIONS */}
                  {inclusionsList.length > 0 && (
                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/45 p-5">
                      <div className="flex items-center gap-2 mb-4">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                          <Check size={14} className="stroke-[3]" />
                        </span>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                          What&apos;s Included
                        </h4>
                      </div>
                      <ul className="space-y-3.5 text-sm sm:text-[15px] text-slate-800">
                        {inclusionsList.map((inc, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            {renderItemIcon(
                              inc.icon,
                              Check,
                              "text-emerald-600",
                            )}
                            <div>
                              <p className="font-semibold text-slate-900">
                                {inc.text}
                              </p>
                              {inc.description && (
                                <p className="mt-0.5 text-xs font-normal text-slate-600 sm:text-sm">
                                  {inc.description}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* EXCLUSIONS */}
                  {exclusionsList.length > 0 && (
                    <div className="rounded-2xl border border-rose-100 bg-rose-50/45 p-5">
                      <div className="flex items-center gap-2 mb-4">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                          <X size={14} className="stroke-[3]" />
                        </span>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800">
                          What&apos;s Not Included
                        </h4>
                      </div>
                      <ul className="space-y-3.5 text-sm sm:text-[15px] text-slate-800">
                        {exclusionsList.map((exc, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            {renderItemIcon(exc.icon, X, "text-rose-500")}
                            <div>
                              <p className="font-semibold text-slate-900">
                                {exc.text}
                              </p>
                              {exc.description && (
                                <p className="mt-0.5 text-xs font-normal text-slate-600 sm:text-sm">
                                  {exc.description}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                {tour.cancellation_policy && tour.cancellation_policy.length > 0 && (
                  <div className="border-t border-slate-200 pt-5">
                    <div className="mb-3 flex items-center gap-3">
                      <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                        <ShieldCheck size={22} className="text-pub-primary" />
                      </span>
                      <div>
                        <h4 className="font-bold text-pub-primary text-base">Cancellation Policy</h4>
                        <p className="text-xs text-slate-500">Your refund depends on when you cancel before departure.</p>
                      </div>
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-blue-100 bg-blue-50/40">
                      <div className="border-b border-blue-100 bg-white/55 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-blue-700">Refund schedule</div>
                      {tour.cancellation_policy.map((rule, index) => {
                        const description = rule.description?.trim();
                        return (
                          <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-blue-100 px-4 py-3.5 last:border-0">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800">{rule.days_before_max == null ? `${rule.days_before_min}+ days before departure` : `${rule.days_before_min}–${rule.days_before_max} days before departure`}</p>
                              <p className="mt-0.5 text-xs text-slate-500">Cancellation window</p>
                              {description && (
                                <p className="mt-2 break-words whitespace-pre-line text-xs leading-5 text-slate-600">{description}</p>
                              )}
                            </div>
                            <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-emerald-700">{rule.refund_percentage}% refund</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* E. ENHANCE YOUR TOUR (Accommodations / Activities / Extensions) */}
            {allEnhancements.length > 0 && (
              <section id="enhance-your-tour" className="space-y-6 pt-2">
                {/* Header Container */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-100 pb-5">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-blue-50/90 border border-blue-200/60 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-blue-700 shadow-2xs">
                      <Sparkles size={13} className="text-blue-600" />
                      <span>Customise Your Journey</span>
                    </div>
                    <h3 className="mt-2.5 text-2xl sm:text-3xl font-black tracking-tight text-slate-950">
                      Enhance Your Tour
                    </h3>
                    <p className="mt-1 text-sm text-slate-500 leading-relaxed max-w-2xl font-normal">
                      Personalise your travel with handpicked accommodation upgrades, curated excursions, dining enhancements, and seamless airport transfers.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm">
                      <Sparkles size={13} className="text-amber-300" />
                      <span>{allEnhancements.length} Upgrades Available</span>
                    </span>
                  </div>
                </div>

                {/* Filter Tabs if multiple categories exist */}
                {false && enhancementTabs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {enhancementTabs.map((tab) => {
                      const Icon = tab.icon;
                      const isActive = enhancementTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setEnhancementTab(tab.id)}
                          className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                            isActive
                              ? "bg-blue-600 text-white shadow-md shadow-blue-600/20 scale-[1.02]"
                              : "bg-slate-100/90 text-slate-600 hover:bg-slate-200/90 hover:text-slate-900"
                          }`}
                        >
                          <Icon size={14} className={isActive ? "text-white" : "text-slate-500"} />
                          <span>{tab.label}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Enhanced Cards Grid */}
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {visibleEnhancements.map((item) => {
                    const CategoryIcon =
                      item.categoryGroup === "stays"
                        ? Hotel
                        : item.categoryGroup === "dining"
                          ? Utensils
                          : item.categoryGroup === "transport"
                            ? (item.categoryLabel.toLowerCase().includes("protection") || item.categoryLabel.toLowerCase().includes("insurance") ? ShieldCheck : Car)
                            : Compass;

                    const iconColor =
                      item.categoryGroup === "stays"
                        ? "text-blue-600"
                        : item.categoryGroup === "dining"
                          ? "text-amber-600"
                          : item.categoryGroup === "transport"
                            ? "text-emerald-600"
                            : "text-violet-600";

                    return (
                      <div
                        key={item.id}
                        className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white transition-all duration-300 hover:-translate-y-1.5 hover:border-blue-400 hover:shadow-2xl hover:shadow-blue-900/10"
                      >
                        {/* Media Cover */}
                        <div className="relative h-48 w-full overflow-hidden bg-slate-950 sm:h-52">
                          {item.image ? (
                            <MarketingImage
                              src={mediaUrl(item.image)}
                              alt={item.title}
                              fill
                              sizes="(max-width: 640px) 100vw, 50vw"
                              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-108"
                            />
                          ) : (
                            <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 text-white/20 overflow-hidden">
                              <div className="absolute inset-0 bg-[radial-gradient(#ffffff15_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
                              <CategoryIcon size={46} className="text-white/20 transition-transform duration-500 group-hover:scale-110" />
                            </div>
                          )}

                          {/* Dark Vignette Gradient Overlay */}
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-slate-950/20" />

                          {/* Floating Top Badges */}
                          <div className="absolute left-3.5 right-3.5 top-3.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-extrabold text-slate-900 shadow-md backdrop-blur-md">
                              <CategoryIcon size={13} className={iconColor} />
                              <span>{item.categoryLabel}</span>
                            </span>
                            <span className="rounded-full bg-slate-950/70 border border-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-md shadow-xs">
                              Add-on
                            </span>
                          </div>

                          {/* Floating Price Over Image */}
                          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                            <div>
                              <span className="block text-[10px] font-bold uppercase tracking-widest text-blue-200">
                                Upgrade From
                              </span>
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-2xl font-black tracking-tight text-white drop-shadow-sm sm:text-3xl">
                                  +{format(item.price ?? 0, item.currency)}
                                </span>
                                <span className="text-xs font-semibold text-blue-200">
                                  {item.pricingMode === "flat" ? "flat rate" : "/ adult"}
                                </span>
                              </div>
                            </div>
                            {item.childPrice != null && (
                              <span className="rounded-lg border border-white/25 bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md shadow-2xs">
                                Child: +{format(item.childPrice, item.currency)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Card Content */}
                        <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                          <div className="space-y-1.5">
                            <h4 className="text-base font-extrabold text-slate-950 transition-colors group-hover:text-blue-600 sm:text-lg line-clamp-1">
                              {item.title}
                            </h4>
                            <p className="text-xs font-normal leading-relaxed text-slate-500 line-clamp-2">
                              {item.description || "Personalise and enhance your itinerary with this curated upgrade."}
                            </p>
                          </div>

                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Assurance Banner */}
                {false && <div className="rounded-3xl border border-blue-100/90 bg-gradient-to-br from-blue-50/90 via-indigo-50/40 to-white p-5 sm:p-6 shadow-xs">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/25">
                        <Sparkles size={20} />
                      </div>
                      <div>
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                          Tailor Your Experience During Checkout
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-600 leading-relaxed max-w-xl font-normal">
                          All optional accommodations, excursions, and transfers are selectable in Step 2 of your booking. Pricing, taxes, and vouchers are itemised with instant confirmation.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={scrollToBooking}
                      className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 transition cursor-pointer"
                    >
                      <span>Check Available Dates</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>}
              </section>
            )}

            {/* Legacy standalone policy is intentionally omitted: the policy lives in Before You Book. */}
            {false && tour.cancellation_policy &&
              tour.cancellation_policy.length > 0 && (
              <div id="policies" className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <ShieldCheck size={16} />
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-950">
                    Cancellation Policy
                  </h3>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/60">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                        <Check size={13} className="stroke-[3]" />
                        <span>Refund Schedule</span>
                      </p>
                      <div className="mt-2 divide-y divide-slate-200/60">
                        {tour.cancellation_policy.map((rule, index) => (
                          <div
                            key={index}
                            className="py-2 flex items-center justify-between"
                          >
                            <span className="font-semibold text-slate-800">
                              {rule.days_before_max == null
                                ? `${rule.days_before_min}+ days before departure`
                                : `${rule.days_before_min}–${rule.days_before_max} days before departure`}
                            </span>
                            <span className="font-bold text-emerald-700">
                              {rule.refund_percentage}% refund
                            </span>
                          </div>
                        ))}
                      </div>
                  </div>
                </div>
              </div>
              )}

            {/* G. REVIEWS (Rendered dynamically only when real reviews exist in backend) */}
            {tour.reviews && tour.reviews.length > 0 && (
              <div id="reviews" className="space-y-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-xl sm:text-2xl font-bold text-slate-950">
                      Guest Reviews &amp; Ratings
                    </h3>
                    <p className="text-xs text-slate-500">Verified reviews</p>
                  </div>
                  {tour.rating_average != null && (
                    <div className="flex items-center gap-2 bg-amber-50 px-3.5 py-1.5 rounded-xl border border-amber-200">
                      <Star
                        size={18}
                        className="fill-amber-400 text-amber-400"
                      />
                      <span className="text-base font-black text-slate-950">
                        {tour.rating_average}
                      </span>
                      <span className="text-xs text-slate-500 font-semibold">
                        / 5.0
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  {tour.reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 font-bold text-xs text-white">
                            {rev.reviewer_name?.charAt(0) || "G"}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              {rev.reviewer_name || "Verified traveller"}
                            </p>
                            {rev.created_at && (
                              <p className="text-[10px] text-slate-500 font-medium">
                                {new Date(rev.created_at).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {Array.from({
                            length: Math.round(rev.rating || 0),
                          }).map((_, s) => (
                            <Star
                              key={s}
                              size={13}
                              className="fill-amber-400 text-amber-400"
                            />
                          ))}
                        </div>
                      </div>
                      {rev.review_text && (
                        <p className="text-xs text-slate-600 leading-relaxed font-normal">
                          {rev.review_text}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ── RIGHT COLUMN: HIGH-CONVERTING STICKY BOOKING WIDGET ── */}
          <aside
            id="booking-widget"
            className="sticky top-10 w-full rounded-2xl border border-blue-100 bg-white p-5 shadow-xl ring-1 ring-slate-900/5 sm:p-6"
          >
            <h3 className="text-lg font-bold text-slate-950">
              Select Date &amp; Travellers
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {destination} Tour Experience
            </p>

            {/* Month Departure Navigation */}
            {monthGroups.length > 0 && (
              <div className="mt-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <button
                  type="button"
                  disabled={safeMonthIndex <= 0}
                  onClick={() => changeMonth(Math.max(0, safeMonthIndex - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-2xs disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft size={16} />
                </button>
                <div ref={monthMenuRef} className="relative min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label="Departure month and year"
                    aria-haspopup="listbox"
                    aria-expanded={monthMenuOpen}
                    onClick={() => setMonthMenuOpen((open) => !open)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-xs font-bold text-[#0B2A52] shadow-2xs outline-none transition hover:border-blue-300 hover:bg-blue-50/20 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                      <Calendar size={13} className="shrink-0 text-blue-600" />
                      <span className="truncate">{currentMonth.name}</span>
                    </span>
                    <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform duration-200 ${monthMenuOpen ? "rotate-180" : ""}`} />
                  </button>
                  {monthMenuOpen && (
                    <div role="listbox" aria-label="Available departure months" className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5 no-scrollbar">
                      {monthGroups.map((month, index) => {
                        const selected = index === safeMonthIndex;
                        return (
                          <button
                            key={month.key}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              changeMonth(index);
                              setMonthMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition cursor-pointer ${selected ? "bg-blue-600 font-bold text-white shadow-xs" : "font-semibold text-slate-700 hover:bg-slate-100"}`}
                          >
                            <span>{month.name}</span>
                            {selected && <Check size={13} className="shrink-0 stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={safeMonthIndex >= monthGroups.length - 1}
                  onClick={() => changeMonth(Math.min(monthGroups.length - 1, safeMonthIndex + 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-2xs disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {requestedDateUnavailable && (
              <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                The requested departure is unavailable or does not have enough seats for your party. Please choose another date.
              </p>
            )}
            {initialDepartureMonth && !selectedDeparture && !requestedDateUnavailable && currentMonth.dates.length > 0 && (
              <p className="mt-3 text-xs font-medium text-slate-600">Select an available departure date to continue.</p>
            )}

            {/* Three departure cards at a time, paged within the selected month. */}
            {currentMonth.dates.length > 0 && (
              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous available dates"
                  disabled={safeDatePageIndex <= 0}
                  onClick={() => {
                    const nextPage = Math.max(0, safeDatePageIndex - 1);
                    setDatePageIndex(nextPage);
                  }}
                  className="flex h-12 w-7 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                {visibleDepartureDates.map((dep) => {
                  const isSelected = selectedDateId === dep.id;
                  const isSoldOut = dep.slotsRemaining != null && dep.slotsRemaining < adults + children;

                  return (
                    <button
                      key={dep.id}
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => setSelectedDateId(dep.id)}
                      className={`group relative flex flex-col items-center justify-between rounded-xl border p-2 sm:p-2.5 text-center transition-all cursor-pointer ${
                        isSelected
                          ? "border-blue-600 bg-gradient-to-b from-blue-50/90 via-sky-50/40 to-blue-50/90 shadow-md ring-2 ring-blue-500/30"
                          : isSoldOut
                          ? "border-slate-100 bg-slate-50/60 opacity-60 cursor-not-allowed"
                          : "border-slate-200/90 bg-white hover:border-blue-300 hover:shadow-xs active:scale-[0.98]"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs">
                          <Check size={10} className="stroke-[3]" />
                        </span>
                      )}
                      <span className={`text-[10px] font-bold uppercase tracking-wider transition-colors ${isSelected ? "text-blue-700" : "text-slate-400 group-hover:text-blue-600"}`}>
                        {dep.dayOfWeek || "Date"}
                      </span>
                      <span className="mt-0.5 block text-xs sm:text-[13px] font-black text-[#0B2A52] leading-tight">
                        {dep.dayNumber ? `${dep.dayNumber} ${dep.monthShort}` : dep.date}
                      </span>
                      <span
                        className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                          dep.urgent
                            ? "bg-amber-50 text-amber-700 ring-1 ring-amber-500/20"
                            : isSoldOut
                            ? "bg-slate-100 text-slate-500"
                            : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${dep.urgent ? "bg-amber-500 animate-pulse" : isSoldOut ? "bg-slate-400" : "bg-emerald-500"}`} />
                        <span className="truncate max-w-[65px]">{dep.seats}</span>
                      </span>
                    </button>
                  );
                })}
                </div>
                <button
                  type="button"
                  aria-label="Next available dates"
                  disabled={safeDatePageIndex >= datePageCount - 1}
                  onClick={() => {
                    const nextPage = Math.min(datePageCount - 1, safeDatePageIndex + 1);
                    setDatePageIndex(nextPage);
                  }}
                  className="flex h-12 w-7 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            )}

            {monthGroups.length > 0 && (
              <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600">
                <p className="font-bold text-slate-700">Can&apos;t find a date that suits you?</p>
                <p>
                  <Link href="/contact" className="font-bold text-blue-600 hover:underline">Get in touch with us</Link>
                  {", or discover "}
                  <Link href="/tours" className="font-bold text-blue-600 hover:underline">similar tours available in {currentMonth.name}</Link>.
                </p>
              </div>
            )}

            {currentMonth.dates.length === 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
                No bookable departure dates available for this period.
              </div>
            )}

            {/* Group Rate Highlights from Backend Pricing Table */}
            {pricingRows.length > 0 && (
              <div className="mt-3 border-t border-slate-100 pt-2.5">
                <div className="mb-1.5 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Group Rate Highlights
                  </h4>
                  <span className="text-[11px] font-bold text-blue-600">
                    {hasFixedDiscount
                      ? "Offer eligibility checked at booking"
                      : hasSpecialOffer
                        ? todaysSpecialOfferLabel
                        : "Auto-applied discount"}
                  </span>
                </div>
                <div className="space-y-1">
                  {pricingRows.map((row, index) => {
                    const isSelected = selectedGroupTier === index;
                    const rowOriginal = Number(
                      row.original_price_per_person ?? row.price_per_person,
                    );
                    const rowComparison = Number(
                      tourvaaDiscountPercent > 0
                        ? row.supplier_discounted_price_per_person ?? rowOriginal
                        : row.storefront_original_price_per_person ?? rowOriginal,
                    );
                    const rowDiscounted = rowComparison > row.price_per_person;
                    // Keep the saving next to the crossed-out price internally
                    // consistent: it is the reduction from that same original
                    // row price, not the separate group-tier saving vs solo.
                    const saveAmount = Math.max(
                      0,
                      Math.round(
                        (rowComparison - row.price_per_person) * 100,
                      ) / 100,
                    );
                    return (
                      <button
                        key={`${row.persons_from}-${row.persons_to ?? "plus"}`}
                        type="button"
                        onClick={() => {
                          const target = Math.min(
                            row.persons_from,
                            maxTravellers,
                          );
                          setAdults(target);
                          setChildren(0);
                        }}
                        className={`grid min-h-10 w-full grid-cols-1 gap-1 rounded-lg border px-3 py-2 text-xs transition sm:grid-cols-[minmax(90px,1fr)_auto] sm:items-center sm:gap-2 cursor-pointer ${
                          isSelected
                            ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/30 font-bold"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span className="truncate text-left font-bold text-slate-900">
                          {groupTierLabel(row.persons_from, row.persons_to)}
                        </span>
                        <span className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 text-left leading-none sm:justify-end sm:text-right">
                          {rowDiscounted && (
                            <span className="text-[10px] font-semibold text-red-500 line-through decoration-red-500">
                              {format(
                                rowComparison,
                                row.currency || tourCurrency,
                              )}
                            </span>
                          )}
                          <span className="whitespace-nowrap font-semibold text-blue-600">
                            {format(
                              row.price_per_person,
                              row.currency || tourCurrency,
                            )}
                            <span className="text-[10px] font-normal text-slate-400">
                              {" "}
                              / pax
                            </span>
                          </span>
                          {saveAmount > 0 && (
                            <span className="whitespace-nowrap text-[10px] font-bold text-emerald-600">
                              (save{" "}
                              {format(saveAmount, row.currency || tourCurrency)}{" "}
                              per person)
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Traveller Steppers */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Who&apos;s Travelling?
                </h4>
                <span className="text-right text-xs font-medium text-slate-500">
                  {tour.max_group_size ? `Min ${minimumTravellers} – up to ${tour.max_group_size} per vehicle` : `Min ${minimumTravellers} guest${minimumTravellers === 1 ? "" : "s"}`}
                  {selectedDeparture?.slotsRemaining != null ? ` · ${selectedDeparture.slotsRemaining} seats available` : ""}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                {/* Adults */}
                <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <div>
                    <p className="font-bold text-slate-900">Adults</p>
                    <p className="text-xs text-slate-600 font-normal">
                      Ages 18+ ({format(unitPrice, tourCurrency)}/pax)
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={adults + children <= minimumTravellers}
                      onClick={() => setAdults((a) => Math.max(Math.max(1, minimumTravellers - children), a - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <Minus size={15} />
                    </button>
                    <span className="w-5 text-center font-black text-slate-950">
                      {adults}
                    </span>
                    <button
                      type="button"
                      disabled={adults + children >= maxTravellers}
                      onClick={() =>
                        setAdults((a) =>
                          Math.min(maxTravellers - children, a + 1),
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>

                {/* Children */}
                <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <div>
                    <p className="font-bold text-slate-900">Children</p>
                    <p className="text-xs text-slate-600 font-normal">
                      Ages 3–17 ({format(childUnitPrice, tourCurrency)}/pax)
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={children <= 0}
                      onClick={() => setChildren((c) => Math.max(0, c - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <Minus size={15} />
                    </button>
                    <span className="w-5 text-center font-black text-slate-950">
                      {children}
                    </span>
                    <button
                      type="button"
                      disabled={adults + children >= maxTravellers}
                      onClick={() =>
                        setChildren((c) =>
                          Math.min(maxTravellers - adults, c + 1),
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Pricing Summary */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Booking Summary
              </h4>

              {selectedEnhancements.length > 0 && (
                <div className="mb-3 rounded-lg border border-blue-100 bg-blue-50/70 p-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-blue-800">Added to your tour</p>
                  <div className="mt-1.5 space-y-1">
                    {selectedEnhancements.map((item) => (
                      <div key={item.id} className="flex justify-between gap-3 text-xs text-slate-700">
                        <span className="truncate">{item.title}</span>
                        <span className="shrink-0 font-semibold">+{format((item.price ?? 0) * (item.pricingMode === "flat" ? 1 : adults) + (item.childPrice ?? 0) * children, item.currency)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between border-t border-blue-100 pt-1.5 text-xs font-bold text-blue-900">
                    <span>Add-ons total</span>
                    <span>+{format(selectedEnhancementTotal, pricingCurrency)}</span>
                  </div>
                </div>
              )}

              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>Total price ({travellerCount} guest{travellerCount > 1 ? "s" : ""})</span>
                  <span className="font-bold text-slate-900">{format(summaryTotalBeforeDiscounts, pricingCurrency)}</span>
                </div>
                {totalDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Customer price after discounts</span>
                    <span>{format(customerPriceAfterDiscounts, pricingCurrency)}</span>
                  </div>
                )}
                {totalDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>You save</span>
                    <span>-{format(totalDiscountAmount, pricingCurrency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>Taxes &amp; fees</span>
                  {quoteTaxAmount > 0 ? (
                    <span className="font-bold text-slate-900">+{format(quoteTaxAmount, pricingCurrency)}</span>
                  ) : (
                    <span className="font-bold text-emerald-600">Included</span>
                  )}
                </div>
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>Booking fees</span>
                  {quoteBookingFeeAmount > 0 ? (
                    <span className="font-bold text-slate-900">+{format(quoteBookingFeeAmount, pricingCurrency)}</span>
                  ) : (
                    <span className="font-bold text-emerald-600">Free</span>
                  )}
                </div>

                <div className="my-2 border-b border-dashed border-slate-200" />

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-slate-900">
                        Total Price
                      </p>
                      {isQuoting && (
                        <span className="inline-flex items-center text-[10px] text-blue-600 font-medium">
                          (updating…)
                        </span>
                      )}
                    </div>
                    {/* <p className="text-xs text-slate-500 font-normal">
                      {totalAmount > 0
                        ? `${format(displayedPerPersonPrice, pricingCurrency)} per traveller`
                        : "Select date & travellers"}
                    </p> */}
                  </div>
                  <strong className="text-2xl font-black text-slate-950">
                    {totalAmount > 0 ? format(totalAmount, pricingCurrency) : "-"}
                  </strong>
                </div>

                {/* Deposit Option in Summary */}
                {!agentBooking && depositDue != null && depositDue > 0 && (
                  <div className="mt-3 rounded-lg bg-blue-50 border border-blue-200/60 p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-900 flex items-center gap-1">
                        <Wallet size={15} className="text-blue-600" />
                        Or pay a deposit today
                        {depositPercent != null ? ` (${depositPercent}%)` : ""}:
                      </span>
                      <span className="font-black text-blue-700">
                        {format(depositDue, pricingCurrency)}
                      </span>
                    </div>
                    {depositOffer?.dueDate && (
                      <p className="mt-1.5 text-xs font-medium leading-5 text-blue-800/80">
                        Balance of {format(Math.max(0, totalAmount - depositDue), pricingCurrency)} due by{" "}
                        {new Date(`${depositOffer.dueDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* CTAs */}
            <div className="mt-5 space-y-2">
              {agentBooking ? (
                <>
                  <div className={`rounded-xl border p-2.5 ${agentReserveEligible ? "border-orange-200 bg-orange-50/60" : "border-slate-200 bg-slate-50"}`}>
                      <button
                        type="button"
                        onClick={() => handleBookNow("reserve")}
                        disabled={!agentReserveEligible || !meetsMinimumParty || !selectedDeparture || !unitPrice || totalAmount <= 0}
                        className="w-full rounded-lg bg-pub-accent py-3 text-sm font-bold text-white shadow-md shadow-orange-500/20 transition hover:bg-[#cf4b24] disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none"
                      >
                        Reserve Now Pay Later
                      </button>
                      <p className="mt-2 text-center text-[10px] font-medium leading-4 text-blue-900/75">
                        {agentReserveEligible ? (
                          <>Full payment to be made
                          {agentReserveDueDate
                            ? ` by ${new Date(`${agentReserveDueDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.`
                            : " before the booking cutoff."}</>
                        ) : "Unavailable for this departure because it is inside the Reserve Now cutoff."}
                      </p>
                    </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <button
                      type="button"
                      onClick={() => handleBookNow("full")}
                      disabled={!meetsMinimumParty || !selectedDeparture || !unitPrice || totalAmount <= 0}
                      className="w-full rounded-lg bg-pub-accent py-3 text-sm font-bold text-white shadow-md shadow-orange-500/20 transition hover:bg-[#cf4b24] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Pay in Full Today
                    </button>
                    <p className="mt-2 text-center text-[10px] font-medium text-slate-500">
                      Pay the full amount and confirm your booking.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  {depositDue != null && depositDue > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleBookNow("reserve")}
                        disabled={!meetsMinimumParty || !selectedDeparture || !unitPrice || totalAmount <= 0}
                        className="w-full rounded-xl bg-pub-accent hover:bg-[#cf4b24] py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <span>Secure with a Deposit ({format(depositDue, pricingCurrency)} today)</span>
                        <ArrowRight size={16} />
                      </button>
                      <div className="flex items-center gap-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400" aria-hidden="true">
                        <span className="h-px flex-1 bg-slate-200" />
                        <span>or</span>
                        <span className="h-px flex-1 bg-slate-200" />
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleBookNow()}
                    disabled={!meetsMinimumParty || !selectedDeparture || !unitPrice || totalAmount <= 0}
                    className="w-full rounded-xl bg-pub-accent hover:bg-[#cf4b24] py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {!unitPrice ? "Price Unavailable" : !selectedDeparture ? "Select Date" : (
                      <><span>Book This Tour</span><ArrowRight size={16} /></>
                    )}
                  </button>
                </>
              )}
            </div>

            <Link
              href="/contact"
              className="mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 transition hover:text-blue-800 hover:underline"
            >
              <MessageCircle size={13} />
              <span>Ask a travel expert</span>
            </Link>

            {/* Trust Assurances */}
            <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-[11px] text-slate-500 font-medium">
              <div className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                <span>256-Bit SSL Encrypted Safe Checkout</span>
              </div>
            </div>
          </aside>
        </div>

        {/* ── 7. SIMILAR TOURS (Rendered only if backend provides them) ── */}
        {tour.similar_tours && tour.similar_tours.length > 0 && (
          <section className="mt-16 border-t border-slate-200 pt-10">
            <h3 className="flex items-center gap-3 text-xl sm:text-2xl font-bold text-pub-primary">
              <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-pub-primary/5 text-pub-primary border border-pub-primary/10 shadow-2xs">
                <Compass size={22} className="text-pub-primary" />
              </span>
              <span>Similar Tours You May Like</span>
            </h3>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {tour.similar_tours.map((sim, sIdx) => (
                <div
                  key={`${sim.id}-${sIdx}`}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div>
                    <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                      {sim.banner_image && (
                        <MarketingImage
                          src={mediaUrl(sim.banner_image)}
                          alt={sim.title}
                          fill
                          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                          className="object-cover transition duration-500 group-hover:scale-105"
                        />
                      )}
                      {sim.number_of_days != null && (
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs">
                          {sim.number_of_days} Days
                        </span>
                      )}
                    </div>

                    <div className="p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                        {sim.country_name || destination}
                      </p>
                      <Link
                        href={
                          sim.slug ? `/tours/${sim.slug}` : `/tours/${sim.id}`
                        }
                        className="mt-1 block text-xs font-bold text-slate-900 line-clamp-1 hover:text-blue-600 transition"
                      >
                        {sim.title}
                      </Link>

                      {sim.rating_average != null && (
                        <div className="mt-2 flex items-center gap-1 text-xs">
                          <Star
                            size={12}
                            className="fill-amber-400 text-amber-400"
                          />
                          <span className="font-bold text-slate-800">
                            {sim.rating_average}
                          </span>
                          {sim.rating_count ? (
                            <span className="text-[10px] text-slate-400">
                              ({sim.rating_count})
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 pt-0">
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                      <div>
                        {sim.price_start_per_person != null && (
                          <>
                            <span className="text-[10px] text-slate-400 uppercase">
                              From
                            </span>
                            <p className="text-xs font-bold text-slate-950">
                              {format(
                                sim.price_start_per_person,
                                sim.currency || tourCurrency,
                              )}
                            </p>
                          </>
                        )}
                      </div>
                      <Link
                        href={
                          sim.slug ? `/tours/${sim.slug}` : `/tours/${sim.id}`
                        }
                        className="rounded-lg bg-pub-primary px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-pub-primary-dark"
                      >
                        View Tour
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <aside
        aria-label="Tour booking summary"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 max-w-full bg-gradient-to-t from-slate-950/10 via-white/75 to-transparent px-2 pb-2 pt-7 sm:px-4 sm:pb-3"
      >
        <div className="pointer-events-auto mx-auto flex min-h-[76px] max-w-[1690px] items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-2.5 shadow-[0_14px_45px_rgba(11,31,58,0.16)] backdrop-blur-xl sm:gap-5 sm:px-5 sm:py-3 lg:px-7">
          <div className="relative hidden h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-[#0B2A52] to-[#155C9D] text-white shadow-md shadow-blue-950/20 sm:flex">
            {galleryItems[0]?.url ? (
              <MarketingImage
                src={galleryItems[0].url}
                alt={galleryItems[0].title || title}
                fill
                sizes="44px"
                className="object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center"><Ticket size={21} className="stroke-[2.2]" /></span>
            )}
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="flex min-w-0 flex-nowrap items-center gap-x-2">
              <p className="min-w-0 flex-1 truncate text-sm font-black tracking-tight text-slate-950 sm:text-base">{title}</p>
              {hasBookingDate && (
                <span className="hidden shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-600/15 md:inline-flex">
                  Date selected
                </span>
              )}
            </div>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.12em] text-slate-500">
                {hasQuote ? "Total" : "From"}
              </span>
              <span className="truncate text-lg font-black tracking-tight text-[#0B2A52] sm:text-2xl">
                {format(totalAmount, pricingCurrency)}
              </span>
              <span className="hidden items-center gap-1 text-xs font-medium text-slate-500 sm:inline-flex">
                <Users size={13} className="text-slate-400" />
                {hasQuote ? `for ${adults + children} traveller${adults + children === 1 ? "" : "s"}` : "per person"}
              </span>
            </div>
          </div>

          {agentBooking ? (
            <div className="flex shrink-0 items-center gap-2 border-l border-slate-100 pl-3 sm:pl-5">
              <button
                type="button"
                onClick={agentReserveEligible && hasBookingDate ? () => handleBookNow("reserve") : scrollToBooking}
                className="hidden min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-pub-accent hover:bg-orange-50 hover:text-pub-accent active:translate-y-px sm:inline-flex"
              >
                {agentReserveEligible && hasBookingDate ? "Reserve" : "Select date"}
              </button>
              <button
                type="button"
                onClick={hasBookingDate && meetsMinimumParty && unitPrice && totalAmount > 0 ? () => handleBookNow("full") : scrollToBooking}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-pub-accent to-[#ef6a28] px-4 py-2.5 text-sm font-black text-white shadow-lg shadow-orange-500/25 transition hover:brightness-95 active:translate-y-px sm:px-6"
              >
                <span>{hasBookingDate ? "Pay in full" : "Check dates"}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-2 border-l border-slate-100 pl-3 sm:pl-5">
              <button
                type="button"
                onClick={scrollToBooking}
                className="hidden min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 active:translate-y-px sm:inline-flex"
              >
                {hasBookingDate ? "Change date" : "Select date"}
              </button>
              <button
                type="button"
                onClick={hasBookingDate && meetsMinimumParty && unitPrice && totalAmount > 0 ? () => handleBookNow() : scrollToBooking}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-pub-accent to-[#ef6a28] px-4 py-2.5 text-sm font-black text-white shadow-lg shadow-orange-500/25 transition hover:brightness-95 active:translate-y-px sm:px-6"
              >
                <span>{hasBookingDate ? "Book now" : "Check dates"}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </main>
  );
}
