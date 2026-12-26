"use client";

/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { CountryCode } from "libphonenumber-js/min";
import { usePublicSettings } from "@/providers/PublicSettingsProvider";
import Link from "next/link";
import {
  LuCalendar as Calendar,
  LuMessageCircle as MessageCircle,
  LuCircleHelp as HelpCircle,
  LuArrowRight as ArrowRight,
  LuChevronDown as ChevronDown,
  LuChevronUp as ChevronUp,
  LuX as X,
  LuCircleAlert as AlertCircle,
  LuCircleCheckBig as CheckCircle,
  LuSend as Send,
  LuPhone as Phone,
  LuMail as Mail,
  LuClock as Clock,
  LuMapPin as MapPin,
  LuSparkles as Sparkles,
  LuShieldCheck as ShieldCheck,
  LuCopy as Copy,
  LuCheck as Check,
} from "react-icons/lu";
import publicApi, { fetchContentBlock } from "@/lib/api/publicClient";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";
import { combinePhone, validateEmail } from "@/lib/utils/validators";
import { dialCodeForIso, phoneValidationError } from "@/lib/utils/phoneCountries";
import CountryPhoneInput from "@/components/ui/CountryPhoneInput";
import FormFieldError from "@/components/ui/FormFieldError";
import OfficesWorldMap from "@/components/public/contact/OfficesWorldMap";

import {
  DEFAULT_HERO, DEFAULT_CHANNELS, DEFAULT_FAQ_HEADING, DEFAULT_FAQS, DEFAULT_FORM,
  DEFAULT_SUPPORT_CARDS, DEFAULT_PARTNERS, DEFAULT_PARTNERS_HEADING, DEFAULT_OFFICES_HEADING,
  OFFICES, OFFICE_CONTACT_META, type FaqItem, type OfficeItem, type PartnerItem, type SupportCardItem,
} from "@/lib/cms/contact";

type ContactFormValues = {
  reservation: "yes" | "no";
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
};

const SUPPLIER_HERO = {
  badge_label: "Tourvaa Supplier Operations",
  response_time_text: "Response < 2h",
  heading: "Support for Your Tours, Bookings & Account",
  subtitle: "Get help with tour listings, booking requests, availability, pricing, payouts, and your supplier account from the Tourvaa operations team.",
};

const SUPPLIER_SUPPORT_CARDS: Required<SupportCardItem>[] = [
  { eyebrow: "Booking Operations", title: "Manage Booking Requests", description: "Review traveller requests, respond to booking updates, and keep your tour availability and operational details accurate.", button_label: "Review Booking Requests", button_url: "/supplier/bookings" },
  { eyebrow: "Tourvaa Support", title: "Message the Operations Team", description: "Contact Tourvaa directly for help with booking decisions, tour publishing, pricing, payments, or supplier account issues.", button_label: "Message Tourvaa Support", button_url: "/supplier/messages" },
  { eyebrow: "Supplier Account", title: "Profile, Documents & Payouts", description: "Keep your company profile, verification documents, bank details, commission preferences, and payout information up to date.", button_label: "Open Supplier Profile", button_url: "/supplier/profile" },
];

const SUPPLIER_FAQS: FaqItem[] = [
  { id: "supplier-bookings", category: "BOOKINGS", question: "How do I respond to a booking request?", answer: "Open Bookings in your supplier workspace to review the request, confirm availability, and send any required update to Tourvaa." },
  { id: "supplier-tours", category: "TOUR LISTINGS", question: "How do I update a tour, price, or availability?", answer: "Use My Tours to edit your itinerary and pricing, then use Calendar & Availability to manage departures and available seats." },
  { id: "supplier-payouts", category: "PAYOUTS", question: "When will I receive a payout?", answer: "Completed bookings are included in the supplier payout workflow. Check Earnings and Payouts for the booking-level status and payment history." },
  { id: "supplier-documents", category: "VERIFICATION", question: "Where can I upload business documents?", answer: "Open My Profile and select Business Verification to upload or replace licences, insurance, and supporting documents." },
];

// Fetches an admin-editable content block and returns its `data`, falling
// back to `def` while loading or whenever the block is empty (same pattern
// as useSectionCopy.ts on the homepage).
function useContactBlock<T extends Record<string, unknown>>(key: string, def: T): T {
  const [data, setData] = useState<T>(def);
  const [preview, setPreview] = useState<T | null>(null);
  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get("cms_preview");
    const combined = target === "contact_page_inquiry" && (key === "contact_page_channels" || key === "contact_page_form");
    if (window.parent === window || (!combined && target !== key)) return;
    const type = "tourvaa:contact:" + target;
    const receive = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== window.location.origin || event.data?.type !== type) return;
      const values = event.data.data;
      const fields = combined ? Object.fromEntries(Object.entries(values)
        .filter(([name]) => name.startsWith("form_") === (key === "contact_page_form"))
        .map(([name, value]) => [name.replace(/^form_/, ""), value])) : values;
      setPreview({ ...def, ...fields });
    };
    window.addEventListener("message", receive);
    window.parent.postMessage(type + ":ready", window.location.origin);
    return () => window.removeEventListener("message", receive);
    // The section defaults are constant during the lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    let active = true;
    fetchContentBlock<T>(key)
      .then((res) => {
        if (active && res?.data && Object.keys(res.data).length) setData({ ...def, ...res.data });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return preview ?? data;
}

export default function ContactPage({ audience }: { audience?: "supplier" | "agent" } = {}) {
  const [isSupplierInquiry, setIsSupplierInquiry] = useState(false);
  const [isAgentInquiry, setIsAgentInquiry] = useState(false);
  const hero = useContactBlock("contact_page_hero", DEFAULT_HERO);
  const supportCardsBlock = useContactBlock<{ items?: SupportCardItem[] }>("contact_page_support_cards", {});
  const formBlock = useContactBlock<Record<string, string>>("contact_page_form", {});
  const copy = { ...DEFAULT_FORM };
  if (!audience && !isAgentInquiry && !isSupplierInquiry) {
    for (const key of Object.keys(copy) as (keyof typeof copy)[]) {
      copy[key] = formBlock[key]?.trim() || DEFAULT_FORM[key];
    }
  }
  const channels = useContactBlock("contact_page_channels", DEFAULT_CHANNELS);
  const faqHeading = useContactBlock("contact_page_faqs", { ...DEFAULT_FAQ_HEADING, items: [] as (Partial<FaqItem>)[] });
  const partnersBlock = useContactBlock("contact_page_partners", { ...DEFAULT_PARTNERS_HEADING, items: [] as PartnerItem[] });
  const officesBlock = useContactBlock("contact_page_offices", { ...DEFAULT_OFFICES_HEADING } as typeof DEFAULT_OFFICES_HEADING & { items?: OfficeItem[] });

  const supportCards = supportCardsBlock.items?.length
    ? [0, 1, 2].map((i) => ({ ...DEFAULT_SUPPORT_CARDS[i], ...supportCardsBlock.items?.[i] }))
    : DEFAULT_SUPPORT_CARDS;
  const supplierHero = { ...DEFAULT_HERO, ...SUPPLIER_HERO };
  const displayHero = isSupplierInquiry ? supplierHero : hero;
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const heroImageSource = heroImageFailed
    ? DEFAULT_HERO.background_image
    : displayHero.background_image || DEFAULT_HERO.background_image;
  const displaySupportCards = isSupplierInquiry ? SUPPLIER_SUPPORT_CARDS : supportCards;
  const displayChannels = isSupplierInquiry
    ? { ...DEFAULT_CHANNELS, badge_text: "Supplier Operations Desk", heading: "Talk to the Supplier Team", subtitle: "For active suppliers, Tourvaa operations can help with tours, booking requests, payments, verification, and account access.", phone_hint: "Supplier operations support and urgent booking assistance", guarantee_title: "Supplier Support Commitment", guarantee_text: "Clear operational guidance for your tours and booking workflow." }
    : channels;
  // Keep support-card navigation on routes that actually exist for the
  // visitor's portal. The previous customer route (`/profile/bookings`) did
  // not exist, and the agent contact page incorrectly sent users there too.
  const bookingSupportHref = isSupplierInquiry
    ? "/supplier/bookings"
    : isAgentInquiry
      ? "/agent-portal/login"
      : "/customer/bookings";
  const messageSupportHref = isSupplierInquiry
    ? "/supplier/messages"
    : isAgentInquiry
      ? "/agent-portal/login"
      : "/customer/support";
  const accountSupportHref = isSupplierInquiry
    ? "/supplier-portal/login?tab=register"
    : isAgentInquiry
      ? "/agent-portal/login?tab=register"
      : "/help-centre";
  const faqs: FaqItem[] = faqHeading.items?.length
    ? faqHeading.items.map((it, i) => ({ id: `faq-${i}`, category: it.category || "", question: it.question || "", answer: it.answer || "" }))
    : DEFAULT_FAQS;
  const displayFaqs = isSupplierInquiry ? SUPPLIER_FAQS : faqs;
  const partners = partnersBlock.items?.length
    ? [0, 1, 2, 3].map((i) => ({ ...DEFAULT_PARTNERS[i], ...partnersBlock.items?.[i] }))
    : DEFAULT_PARTNERS;
  const officeItems = officesBlock.items;
  const legacyOfficesById = new Map(OFFICES.map((office) => [office.id, office]));
  const displayOffices = Array.isArray(officeItems)
    ? officeItems.map((item, index) => {
        const legacy = legacyOfficesById.get(item.office_id || "");
        const latitude = item.latitude == null || item.latitude === "" ? legacy?.lat : Number(item.latitude);
        const longitude = item.longitude == null || item.longitude === "" ? legacy?.lng : Number(item.longitude);
        return {
          id: item.office_id || `office-${index + 1}`,
          location: item.location?.trim() || (legacy ? `${legacy.city}, ${legacy.country}` : "Office location"),
          addressLine1: item.address_line1 || legacy?.addressLine1 || "",
          addressLine2: item.address_line2 || legacy?.addressLine2 || "",
          phone: item.phone || OFFICE_CONTACT_META[item.office_id || ""]?.phone || "",
          hours: item.hours || OFFICE_CONTACT_META[item.office_id || ""]?.hours || "",
          timezone: item.timezone || OFFICE_CONTACT_META[item.office_id || ""]?.timeZone || "",
          lat: latitude != null && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 ? latitude : null,
          lng: longitude != null && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 ? longitude : null,
        };
      })
    : OFFICES.map((office) => ({
        id: office.id,
        location: `${office.city}, ${office.country}`,
        addressLine1: office.addressLine1,
        addressLine2: office.addressLine2,
        phone: OFFICE_CONTACT_META[office.id]?.phone || "",
        hours: OFFICE_CONTACT_META[office.id]?.hours || "",
        timezone: OFFICE_CONTACT_META[office.id]?.timeZone || "",
        lat: office.lat,
        lng: office.lng,
      }));

  const { supportEmail } = usePublicSettings();
  const contactDisplayEmail = audience ? supportEmail : (channels.contact_email || "").trim() || supportEmail;
  const [openFaqId, setOpenFaqId] = useState<string>("cancellation");
  const [activeOfficeId, setActiveOfficeId] = useState<string>("nz");
  const [officeSelectionVersion, setOfficeSelectionVersion] = useState(0);

  useEffect(() => {
    if (!displayOffices.some((office) => office.id === activeOfficeId)) {
      setActiveOfficeId(displayOffices[0]?.id ?? "");
    }
  }, [activeOfficeId, displayOffices]);

  // Email copy state
  const [emailCopied, setEmailCopied] = useState(false);

  const selectOffice = (id: string) => {
    setActiveOfficeId(id);
    setOfficeSelectionVersion((version) => version + 1);
  };

  // Inquiry form state
  const {
    clearErrors,
    formState: { errors },
    handleSubmit,
    register,
    setError: setFieldError,
    setValue,
    control,
  } = useForm<ContactFormValues>({
    defaultValues: {
      reservation: "no",
      name: "",
      phone: "",
      email: "",
      subject: "General Inquiry",
      message: "",
    },
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const form = useWatch({ control });
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sent, setSent] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [phoneCountryIso, setPhoneCountryIso] = useState<CountryCode>("IN");

  useEffect(() => {
    register("name", {
      required: copy.name_required,
      validate: (value) => value.trim().length >= 2 || copy.name_short,
    });
    register("email", {
      required: copy.email_required,
      validate: (value) => validateEmail(value.trim()) || copy.email_invalid,
    });
    register("message", {
      required: copy.message_required,
      validate: (value) => value.trim().length >= 10 || copy.message_short,
    });
  }, [register, copy.name_required, copy.name_short, copy.email_required, copy.email_invalid, copy.message_required, copy.message_short]);

  useEffect(() => {
    const context = audience ?? new URLSearchParams(window.location.search).get("context");
    setIsSupplierInquiry(context === "supplier");
    setIsAgentInquiry(context === "agent");
  }, [audience]);

  useEffect(() => {
    setHeroImageFailed(false);
  }, [displayHero.background_image]);

  useEffect(() => {
    if (isSupplierInquiry) {
      setValue("reservation", "no");
      setValue("subject", "Supplier Registration & Onboarding");
    }
    if (isAgentInquiry) {
      setValue("reservation", "no");
      setValue("subject", "Agent Account Support");
    }
  }, [isAgentInquiry, isSupplierInquiry, setValue]);

  // Modal state
  const [showInquiryModal, setShowInquiryModal] = useState<boolean>(false);

  const handleOpenChat = () => {
    window.dispatchEvent(new CustomEvent("tourvaa:open-chat"));
  };

  const toggleFaq = (id: string) => {
    setOpenFaqId((prev) => (prev === id ? "" : id));
  };

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(contactDisplayEmail);
    setEmailCopied(true);
    setTimeout(() => setEmailCopied(false), 2000);
  };

  const submitInquiry = async (formValues: ContactFormValues) => {
    const email = formValues.email.trim();
    const phone = formValues.phone
      ? combinePhone(dialCodeForIso(phoneCountryIso), formValues.phone)
      : "";
    const mobileError = formValues.phone ? phoneValidationError(phoneCountryIso, formValues.phone) : null;
    if (mobileError) {
      setFieldError("phone", { type: "validate", message: mobileError });
      return;
    }
    // The embedded CMS preview should exercise validation and confirmation without sending mail.
    if (window.parent !== window && new URLSearchParams(window.location.search).has("cms_preview")) {
      setError("");
      setSent(true);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await publicApi.post("/contact", {
        name: formValues.name.trim(),
        email,
        phone,
        audience: isSupplierInquiry ? "supplier" : isAgentInquiry ? "agent" : "public",
        enquiry_type: formValues.subject || "General Inquiry",
        subject: formValues.subject || "General Inquiry",
        message: `${isSupplierInquiry ? "Existing supplier account: " : isAgentInquiry ? "Existing agent account: " : "Reservation number: "}${formValues.reservation === "yes" ? "Yes" : "No"}\n\n${formValues.message}`,
      });
      setSent(true);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAFAFC] text-slate-900 pb-24">
      {/* ── 1. Hero Landscape Banner ── */}
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 pt-4 sm:pt-6">
        <section className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-[0_18px_48px_-36px_rgba(11,31,58,0.5)]">
          <div className="grid min-h-[560px] grid-cols-1 lg:min-h-[420px] lg:grid-cols-[1.08fr_0.92fr]">
            <div className="relative min-h-[240px] overflow-hidden sm:min-h-[300px] lg:min-h-0">
              <img
                src={heroImageSource}
                title={displayHero.badge_label || DEFAULT_HERO.badge_label}
                alt={displayHero.image_alt || DEFAULT_HERO.image_alt}
                className="h-full w-full object-cover object-center"
                onError={() => setHeroImageFailed(true)}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/15 via-transparent to-white/10 lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-white/25" />
            </div>

            <div className="flex items-center bg-white px-6 py-10 sm:px-10 lg:px-14">
              <div className="max-w-lg">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#E9672B] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm">
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{displayHero.response_time_text || DEFAULT_HERO.response_time_text}</span>
                </div>
                <h1 className="mt-5 font-heading text-3xl font-black leading-tight tracking-tight text-[#0B1F3A] sm:text-4xl lg:text-[42px]">
                  {displayHero.heading || DEFAULT_HERO.heading}
                </h1>
                <p className="mt-4 max-w-md text-sm font-medium leading-relaxed text-slate-700 sm:text-base">
                  {displayHero.subtitle || DEFAULT_HERO.subtitle}
                </p>
                <a
                  href="#contact-form-section"
                  className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#0B1F3A] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#173862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] focus-visible:ring-offset-2 active:translate-y-px"
                >
                  {displayHero.button_label || DEFAULT_HERO.button_label}
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ── 2. Three Support Cards Grid ── */}
      <section
        id="help-cards"
        className="mx-auto max-w-[1380px] px-4 sm:px-6 pt-10 sm:pt-12"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Existing Booking */}
          <div className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Calendar size={22} />
              </div>
              <span className="mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-sky-700">
                {displaySupportCards[0].eyebrow}
              </span>
              <h3 className="mt-1 text-lg font-bold text-slate-950 leading-snug font-heading">
                {displaySupportCards[0].title}
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 font-normal leading-relaxed">
                {displaySupportCards[0].description}
              </p>
            </div>
            <Link
              href={displaySupportCards[0].button_url && !isSupplierInquiry && !isAgentInquiry ? displaySupportCards[0].button_url : bookingSupportHref}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold px-5 py-3 w-fit shadow-xs transition"
            >
              <span>{isSupplierInquiry ? "Supplier Sign-in" : isAgentInquiry ? "Agent Sign-in" : displaySupportCards[0].button_label || "Manage My Bookings"}</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {/* Card 2: Live Chat */}
          <div className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <MessageCircle size={22} />
              </div>
              <span className="mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-amber-700">
                {displaySupportCards[1].eyebrow}
              </span>
              <h3 className="mt-1 text-lg font-bold text-slate-950 leading-snug font-heading">
                {displaySupportCards[1].title}
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 font-normal leading-relaxed">
                {displaySupportCards[1].description}
              </p>
            </div>
            {(isSupplierInquiry || isAgentInquiry) ? <Link
              href={messageSupportHref}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold px-5 py-3 w-fit shadow-xs transition"
            >
              <span>{isSupplierInquiry ? "Supplier Sign-in" : "Agent Sign-in"}</span>
              <ArrowRight size={14} />
            </Link> : displaySupportCards[1].button_url ? <Link
              href={displaySupportCards[1].button_url}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold px-5 py-3 w-fit shadow-xs transition"
            >
              <span>{displaySupportCards[1].button_label || "Launch Live Chat"}</span>
              <ArrowRight size={14} />
            </Link> : <button
              type="button"
              onClick={handleOpenChat}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold px-5 py-3 w-fit shadow-xs transition"
            ><span>{displaySupportCards[1].button_label || "Launch Live Chat"}</span><ArrowRight size={14} /></button>}
          </div>

          {/* Card 3: Help Center */}
          <div className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <HelpCircle size={22} />
              </div>
              <span className="mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                {displaySupportCards[2].eyebrow}
              </span>
              <h3 className="mt-1 text-lg font-bold text-slate-950 leading-snug font-heading">
                {displaySupportCards[2].title}
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 font-normal leading-relaxed">
                {displaySupportCards[2].description}
              </p>
            </div>
            <Link
              href={!isSupplierInquiry && !isAgentInquiry && displaySupportCards[2].button_url ? displaySupportCards[2].button_url : accountSupportHref}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold px-5 py-3 w-fit shadow-xs transition"
            >
              <span>{isSupplierInquiry ? "Create Supplier Account" : isAgentInquiry ? "Create Agent Account" : displaySupportCards[2].button_label || "Browse Knowledge Base"}</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── 3. Embedded Direct Contact Form & Channels Hub ── */}
      <section
        id="contact-form-section"
        className="mx-auto max-w-[1380px] px-4 sm:px-6 pt-16 sm:pt-20"
      >
        <div className="overflow-hidden rounded-[26px] border border-slate-200/90 bg-white shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Column: Direct Communication Channels */}
            <div className="lg:col-span-5 bg-gradient-to-br from-[#0B1F3A] to-slate-900 p-8 sm:p-10 text-white flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white backdrop-blur-xs">
                  <ShieldCheck size={14} className="text-emerald-400" />
                  <span>{displayChannels.badge_text || DEFAULT_CHANNELS.badge_text}</span>
                </span>
                <h2 className="mt-4 text-2xl sm:text-3xl font-black text-white font-heading">
                  {displayChannels.heading || DEFAULT_CHANNELS.heading}
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-white/80 font-normal leading-relaxed">
                  {displayChannels.subtitle || DEFAULT_CHANNELS.subtitle}
                </p>

                {/* Direct Channel Items */}
                <div className="mt-8 space-y-5">
                  {/* Phone Hotline */}
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white backdrop-blur-xs">
                      <Phone size={18} />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white/60">
                        {displayChannels.phone_label || DEFAULT_CHANNELS.phone_label}
                      </div>
                      <a
                        href={`tel:${displayChannels.phone_href || DEFAULT_CHANNELS.phone_href}`}
                        className="text-sm font-bold text-white hover:text-sky-300 transition-colors"
                      >
                        {displayChannels.phone_display || DEFAULT_CHANNELS.phone_display}
                      </a>
                      <div className="text-[11px] text-white/60 mt-0.5">
                        {displayChannels.phone_hint || DEFAULT_CHANNELS.phone_hint}
                      </div>
                    </div>
                  </div>

                  {/* Public display email is managed in Website CMS > Contact Us. */}
                  {contactDisplayEmail && (
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white backdrop-blur-xs">
                      <Mail size={18} />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white/60">
                        {displayChannels.email_label || DEFAULT_CHANNELS.email_label}
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={`mailto:${contactDisplayEmail}`}
                          aria-label={`Email ${contactDisplayEmail}`}
                          className="text-sm font-bold text-white hover:text-sky-300 transition-colors"
                        >
                          {contactDisplayEmail}
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          className="rounded-md bg-white/15 p-1 text-white/80 hover:bg-white/30 transition"
                          title={displayChannels.copy_label || DEFAULT_CHANNELS.copy_label}
                        >
                          {emailCopied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Operational Hours */}
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white backdrop-blur-xs">
                      <Clock size={18} />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white/60">
                        {displayChannels.hours_label || DEFAULT_CHANNELS.hours_label}
                      </div>
                      <div className="text-sm font-bold text-white">
                        {displayChannels.hours_value || DEFAULT_CHANNELS.hours_value}
                      </div>
                      <div className="text-[11px] text-white/60 mt-0.5">
                        {displayChannels.hours_hint || DEFAULT_CHANNELS.hours_hint}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Guarantee Banner */}
              <div className="mt-10 rounded-2xl bg-white/10 p-4 backdrop-blur-xs border border-white/15">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                    <CheckCircle size={16} />
                  </span>
                  <div className="text-xs">
                    <span className="font-bold text-white block">
                      {displayChannels.guarantee_title || DEFAULT_CHANNELS.guarantee_title}
                    </span>
                    <span className="text-white/75 block mt-0.5">
                      {displayChannels.guarantee_text || DEFAULT_CHANNELS.guarantee_text}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Embedded Contact Form */}
            <div id="message-form" className="lg:col-span-7 scroll-mt-24 p-8 sm:p-10">
              {sent ? (
                <div className="py-12 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 shadow-xs">
                    <CheckCircle size={36} />
                  </div>
                  <h3 className="mt-5 text-2xl font-bold text-slate-950 font-heading">
                    {copy.success_title}
                  </h3>
                  <p className="mt-2 max-w-md mx-auto text-sm text-slate-600 font-normal leading-relaxed">
                    {copy.success_before} <strong>{form.email}</strong> {copy.success_after}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      clearErrors();
                      setValue("reservation", "no");
                      setValue("name", "");
                      setValue("phone", "");
                      setValue("email", "");
                      setValue(
                        "subject",
                        isSupplierInquiry ? "Supplier Registration & Onboarding" : isAgentInquiry ? "Agent Account Support" : "General Inquiry",
                      );
                      setValue("message", "");
                    }}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0B1F3A] px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
                  >
                    <span>{copy.again}</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-2xl sm:text-3xl font-bold text-slate-950 font-heading">
                        {isSupplierInquiry ? "Supplier Registration Support" : isAgentInquiry ? "Agent Support" : copy.title}
                      </h3>
                      <p className="mt-1 text-xs sm:text-sm text-slate-500">
                        {isSupplierInquiry ? "Tell us where you are in registration and our supplier onboarding team will help." : isAgentInquiry ? "Tell us what you need help with and our agent support team will respond." : copy.intro}
                      </p>
                    </div>
                  </div>

                  {error && (
                    <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-red-50 p-3 text-xs text-red-700 border border-red-200">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmit(submitInquiry)} noValidate className="mt-6 space-y-4">
                    {/* Booking Status Radio */}
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5">
                      <label className="block text-xs font-bold text-slate-800">
                        {isSupplierInquiry ? "Do you already have a supplier account?" : isAgentInquiry ? "Do you already have an agent account?" : copy.question}
                      </label>
                      <div className="mt-2 flex gap-6 text-xs font-semibold text-slate-700">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="reservation"
                            value="no"
                            checked={form.reservation === "no"}
                            onChange={() => setValue("reservation", "no")}
                            className="accent-pub-secondary"
                          />
                          <span>{isSupplierInquiry ? "No, I am registering as a supplier" : isAgentInquiry ? "No, I am applying as an agent" : copy.no}</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="reservation"
                            value="yes"
                            checked={form.reservation === "yes"}
                            onChange={() => setValue("reservation", "yes")}
                            className="accent-pub-secondary"
                          />
                          <span>{isSupplierInquiry ? "Yes, I need help with my supplier account" : isAgentInquiry ? "Yes, I need help with my agent account" : copy.yes}</span>
                        </label>
                      </div>
                    </div>

                    {/* Name & Phone Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700">
                          {copy.name} <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={form.name}
                          onChange={(e) => { setValue("name", e.target.value, { shouldDirty: true, shouldValidate: true }); clearErrors("name"); }}
                          aria-invalid={Boolean(errors.name)}
                          aria-describedby={errors.name ? "contact-name-error" : undefined}
                          placeholder={copy.name_hint}
                          className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-xs sm:text-sm outline-none focus:border-pub-secondary focus:ring-1 focus:ring-pub-secondary/20 transition"
                        />
                        <FormFieldError id="contact-name-error" message={errors.name?.message} />
                      </div>

                      <CountryPhoneInput
                        className="mt-0"
                        countryIso={phoneCountryIso}
                        number={form.phone ?? ""}
                        onCountryChange={(iso) => {
                          setPhoneCountryIso(iso);
                          clearErrors("phone");
                          setError("");
                        }}
                        onNumberChange={(phone) => {
                          setValue("phone", phone, { shouldDirty: true });
                          clearErrors("phone");
                          setError("");
                        }}
                        label={copy.phone}
                        countryLabel={copy.country_label}
                        placeholder={copy.phone_hint}
                        helpText={copy.phone_help}
                        errorMessage={errors.phone?.message}
                      />
                    </div>

                    {/* Email & Subject Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700">
                          {copy.email} <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="email"
                          value={form.email}
                          onChange={(e) => { setValue("email", e.target.value, { shouldDirty: true, shouldValidate: true }); clearErrors("email"); }}
                          aria-invalid={Boolean(errors.email)}
                          aria-describedby={errors.email ? "contact-email-error" : undefined}
                          placeholder={copy.email_hint}
                          className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-xs sm:text-sm outline-none focus:border-pub-secondary focus:ring-1 focus:ring-pub-secondary/20 transition"
                        />
                        <FormFieldError id="contact-email-error" message={errors.email?.message} />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700">
                          {copy.topic}
                        </label>
                        <select
                          value={form.subject}
                          onChange={(e) => setValue("subject", e.target.value)}
                          className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-xs sm:text-sm outline-none focus:border-pub-secondary focus:ring-1 focus:ring-pub-secondary/20 transition bg-white"
                        >
                          {isSupplierInquiry ? (
                            <>
                              <option value="Supplier Registration & Onboarding">Registration &amp; onboarding</option>
                              <option value="Supplier Verification Documents">Verification documents</option>
                              <option value="Supplier Portal Access">Supplier portal access</option>
                              <option value="Supplier Tour Listing & Pricing">Tour listing &amp; pricing</option>
                              <option value="Supplier Payouts & Bank Details">Payouts &amp; bank details</option>
                              <option value="Supplier Other">Other supplier question</option>
                            </>
                          ) : (
                            <>
                              <option value="General Inquiry">{copy.topic_general}</option>
                              <option value="Booking Assistance">{copy.topic_booking}</option>
                              <option value="Custom Group Tour">{copy.topic_group}</option>
                              <option value="Operator Partnership">{copy.topic_partner}</option>
                              <option value="Feedback or Complaint">{copy.topic_feedback}</option>
                            </>
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Message Area */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        {copy.message} <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        rows={4}
                        value={form.message}
                        onChange={(e) => { setValue("message", e.target.value, { shouldDirty: true, shouldValidate: true }); clearErrors("message"); }}
                        aria-invalid={Boolean(errors.message)}
                        aria-describedby={errors.message ? "contact-message-error" : undefined}
                        placeholder={isSupplierInquiry ? "Tell us about your business, registration stage, documents, or supplier portal question..." : copy.message_hint}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-xs sm:text-sm outline-none focus:border-pub-secondary focus:ring-1 focus:ring-pub-secondary/20 transition resize-none"
                      />
                      <FormFieldError id="contact-message-error" message={errors.message?.message} />
                    </div>

                    {/* Submit Button */}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] text-xs sm:text-sm font-bold text-white shadow-md hover:bg-slate-800 disabled:opacity-50 transition"
                    >
                      {submitting ? (
                        copy.sending
                      ) : (
                        <>
                          <Send size={14} />
                          <span>{isSupplierInquiry ? "Send Message to Supplier Desk" : copy.button}</span>
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Frequently Asked Questions ── */}
      <section
        id="faqs"
        className="mx-auto max-w-4xl px-4 sm:px-6 pt-20 sm:pt-28"
      >
        <div className="text-center">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-pub-secondary">
            {faqHeading.eyebrow || DEFAULT_FAQ_HEADING.eyebrow}
          </span>
          <h2 className="mt-1 text-2xl sm:text-3xl font-black text-slate-950 font-heading">
            {faqHeading.heading || DEFAULT_FAQ_HEADING.heading}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-slate-500">
            {faqHeading.subtitle || DEFAULT_FAQ_HEADING.subtitle}
          </p>
        </div>

        <div className="mt-10 space-y-3.5">
          {displayFaqs.map((faq) => {
            const isOpen = openFaqId === faq.id;

            return (
              <div
                key={faq.id}
                className={`transition-all duration-200 overflow-hidden rounded-2xl border ${
                  isOpen
                    ? "border-sky-300 bg-sky-50/50 p-6 shadow-2xs"
                    : "border-slate-200/80 bg-white p-5 hover:border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(faq.id)}
                  className="w-full flex items-center justify-between text-left gap-4 cursor-pointer"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 block mb-1">
                      {faq.category}
                    </span>
                    <span
                      className={`text-sm sm:text-base font-bold font-heading transition-colors ${
                        isOpen ? "text-slate-950" : "text-slate-800 hover:text-slate-950"
                      }`}
                    >
                      {faq.question}
                    </span>
                  </div>

                  {isOpen ? (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pub-accent text-white shadow-xs">
                      <ChevronUp size={16} />
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 transition">
                      <ChevronDown size={16} />
                    </span>
                  )}
                </button>

                {isOpen && (
                  <div className="mt-3.5 text-xs sm:text-sm text-slate-600 font-normal leading-relaxed pt-2 border-t border-sky-200/60">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 5. "How can we help?" 4-Card Partner Hub ── */}
      <section id="contact-partners" className="mx-auto max-w-[1380px] px-4 sm:px-6 pt-20 sm:pt-28">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-pub-secondary">
              {partnersBlock.eyebrow || DEFAULT_PARTNERS_HEADING.eyebrow}
            </span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-black text-slate-950 font-heading">
              {partnersBlock.heading || DEFAULT_PARTNERS_HEADING.heading}
            </h2>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-slate-500 sm:text-sm">
            {partnersBlock.subtitle || DEFAULT_PARTNERS_HEADING.subtitle}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 1: Operators */}
          <div className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                <img
                  src={partners[0].image || DEFAULT_PARTNERS[0].image}
                  alt={partners[0].title || DEFAULT_PARTNERS[0].title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 rounded-md bg-[#0B1F3A]/80 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white">
                  {partners[0].badge}
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-slate-950 font-heading">
                  {partners[0].title}
                </h3>
                <div className="mt-2.5 space-y-2 text-xs text-slate-600 leading-relaxed font-normal">
                  <p>{partners[0].description}</p>
                </div>
              </div>
            </div>
            <div className="p-5 pt-0">
              <Link
                href={partners[0].button_url || DEFAULT_PARTNERS[0].button_url}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-pub-secondary hover:underline"
              >
                <span>{partners[0].button_label || DEFAULT_PARTNERS[0].button_label}</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 2: Travel Agents */}
          <div className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                <img
                  src={partners[1].image || DEFAULT_PARTNERS[1].image}
                  alt={partners[1].title || DEFAULT_PARTNERS[1].title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 rounded-md bg-[#0B1F3A]/80 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white">
                  {partners[1].badge}
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-slate-950 font-heading">
                  {partners[1].title}
                </h3>
                <div className="mt-2.5 space-y-2 text-xs text-slate-600 leading-relaxed font-normal">
                  <p>{partners[1].description}</p>
                </div>
              </div>
            </div>
            <div className="p-5 pt-0">
              <Link
                href={partners[1].button_url || DEFAULT_PARTNERS[1].button_url}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-pub-secondary hover:underline"
              >
                <span>{partners[1].button_label || DEFAULT_PARTNERS[1].button_label}</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 3: Distribution Partners */}
          <div className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                <img
                  src={partners[2].image || DEFAULT_PARTNERS[2].image}
                  alt={partners[2].title || DEFAULT_PARTNERS[2].title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 rounded-md bg-[#0B1F3A]/80 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white">
                  {partners[2].badge}
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-slate-950 font-heading">
                  {partners[2].title}
                </h3>
                <div className="mt-2.5 space-y-2 text-xs text-slate-600 leading-relaxed font-normal">
                  <p>{partners[2].description}</p>
                </div>
              </div>
            </div>
            <div className="p-5 pt-0">
              <Link
                href={partners[2].button_url || DEFAULT_PARTNERS[2].button_url}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-pub-secondary hover:underline"
              >
                <span>{partners[2].button_label || DEFAULT_PARTNERS[2].button_label}</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 4: Media */}
          <div className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:border-slate-300 hover:shadow-md transition-all duration-200">
            <div>
              <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                <img
                  src={partners[3].image || DEFAULT_PARTNERS[3].image}
                  alt={partners[3].title || DEFAULT_PARTNERS[3].title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 rounded-md bg-[#0B1F3A]/80 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white">
                  {partners[3].badge}
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-slate-950 font-heading">
                  {partners[3].title}
                </h3>
                <div className="mt-2.5 space-y-2 text-xs text-slate-600 leading-relaxed font-normal">
                  <p>{partners[3].description}</p>
                </div>
              </div>
            </div>
            <div className="p-5 pt-0">
              <Link
                href={partners[3].button_url || DEFAULT_PARTNERS[3].button_url}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-pub-secondary hover:underline"
              >
                <span>{partners[3].button_label || DEFAULT_PARTNERS[3].button_label}</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. "Our Offices" Section with Dotted World Map ── */}
      <section
        id="offices"
        className="mx-auto max-w-[1380px] px-4 sm:px-6 pt-20 sm:pt-28"
      >
        <div className="max-w-xl">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-pub-secondary">
            {officesBlock.eyebrow || DEFAULT_OFFICES_HEADING.eyebrow}
          </span>
          <h2 className="mt-1 text-2xl sm:text-3xl font-black text-slate-950 font-heading">
            {officesBlock.heading || DEFAULT_OFFICES_HEADING.heading}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500 font-medium">
            {officesBlock.subtitle || DEFAULT_OFFICES_HEADING.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-8 items-center">
          {/* Left Column: CMS-managed office cards */}
          <div className="space-y-3.5">
            {displayOffices.length ? displayOffices.map((office) => {
              const isSelected = activeOfficeId === office.id;
              return (
                <button
                  type="button"
                  aria-pressed={isSelected}
                  key={office.id}
                  onClick={() => selectOffice(office.id)}
                  className={`w-full text-left cursor-pointer rounded-2xl p-5 transition-all duration-200 ${
                    isSelected
                      ? "bg-white border-2 border-pub-secondary shadow-md ring-2 ring-sky-100"
                      : "bg-white border border-slate-200/80 hover:border-slate-300 shadow-2xs"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-lg font-bold font-heading ${
                        isSelected ? "text-pub-secondary" : "text-slate-900"
                      }`}
                    >
                      {office.location}
                    </span>
                    {isSelected && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                        {office.lat !== null && office.lng !== null ? officesBlock.active_label || DEFAULT_OFFICES_HEADING.active_label : officesBlock.selected_label || DEFAULT_OFFICES_HEADING.selected_label}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 text-xs text-slate-600 space-y-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <MapPin size={12} className="text-slate-400 shrink-0" />
                      <span>{[office.addressLine1, office.addressLine2].filter(Boolean).join(", ")}</span>
                    </div>
                    {(office.hours || office.timezone) && (
                      <>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Clock size={12} className="text-slate-400 shrink-0" />
                          <span>{office.hours}{office.timezone ? `${office.hours ? " · " : ""}${office.timezone}` : ""}</span>
                        </div>
                      </>
                    )}
                    {office.phone && <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-semibold pt-1 text-pub-secondary"><Phone size={12} className="shrink-0" /><span>{office.phone}</span></div>}
                  </div>
                </button>
              );
            }) : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No offices are currently listed.</div>}
          </div>

          {/* Right Column: Dotted World Map Graphic */}
          <div className="w-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <OfficesWorldMap
              activeOfficeId={activeOfficeId}
              onSelectOffice={selectOffice}
              selectionVersion={officeSelectionVersion}
              offices={displayOffices.filter((office): office is typeof office & { lat: number; lng: number } => office.lat !== null && office.lng !== null).map((office) => ({ id: office.id, location: office.location, lat: office.lat, lng: office.lng }))}
            />
          </div>
        </div>
      </section>

      {/* ── Direct Inquiry Modal (Triggered when needed) ── */}
      {showInquiryModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setShowInquiryModal(false)}
        >
          <div
            className="relative max-w-lg w-full rounded-[24px] bg-white p-6 sm:p-8 shadow-2xl border border-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowInquiryModal(false)}
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors"
            >
              <X size={16} />
            </button>

            {sent ? (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle size={32} />
                </span>
                <h3 className="mt-4 text-xl font-bold text-slate-950 font-heading">
                  Message Sent!
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-500">
                  Thank you for reaching out. One of our travel specialists will respond within 2 hours.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setShowInquiryModal(false);
                  }}
                  className="mt-6 rounded-xl bg-[#0B1F3A] px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-slate-800 transition"
                >
                  Close
                </button>
              </div>
            ) : (
              <>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 font-heading">
                  Ask a Question
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Submit your travel question or reservation inquiry directly to our concierge.
                </p>

                {error && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 p-2.5 text-xs text-red-600 border border-red-200">
                    <AlertCircle size={14} />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit(submitInquiry)} noValidate className="mt-4 space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => { setValue("name", e.target.value, { shouldDirty: true, shouldValidate: true }); clearErrors("name"); }}
                        aria-invalid={Boolean(errors.name)}
                        aria-describedby={errors.name ? "contact-modal-name-error" : undefined}
                        placeholder="e.g. Alex Henderson"
                        className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-pub-secondary"
                      />
                      <FormFieldError id="contact-modal-name-error" message={errors.name?.message} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => { setValue("phone", e.target.value, { shouldDirty: true }); clearErrors("phone"); }}
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? "contact-modal-phone-error" : undefined}
                        placeholder="e.g. +1 (555) 234-5678"
                        className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-pub-secondary"
                      />
                      <FormFieldError id="contact-modal-phone-error" message={errors.phone?.message} />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => { setValue("email", e.target.value, { shouldDirty: true, shouldValidate: true }); clearErrors("email"); }}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "contact-modal-email-error" : undefined}
                      placeholder="alex.henderson@example.com"
                      className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-pub-secondary"
                    />
                    <FormFieldError id="contact-modal-email-error" message={errors.email?.message} />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={form.message}
                      onChange={(e) => { setValue("message", e.target.value, { shouldDirty: true, shouldValidate: true }); clearErrors("message"); }}
                      aria-invalid={Boolean(errors.message)}
                      aria-describedby={errors.message ? "contact-modal-message-error" : undefined}
                      placeholder="How can we help you?"
                      className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-pub-secondary resize-none"
                    />
                    <FormFieldError id="contact-modal-message-error" message={errors.message?.message} />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] text-xs font-bold text-white shadow-md hover:bg-slate-800 disabled:opacity-50"
                  >
                    {submitting ? "Sending..." : "Submit Inquiry"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
