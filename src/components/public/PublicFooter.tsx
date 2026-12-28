"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaTiktok,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import { LuChevronDown as ChevronDown } from "react-icons/lu";
import { PUBLIC_HEADER_COUNTRY_CODES, useCurrency } from "@/hooks/useCurrency";
import {
  CmsFooterSection,
  PublicCountry,
  SocialLinksBlock,
  fetchContentBlock,
  fetchFooterSections,
  fetchPublicCountries,
} from "@/lib/api/publicClient";
import { usePublicSettings } from "@/providers/PublicSettingsProvider";
import { destinationUrl, slugifyTourSegment } from "@/lib/utils/tourUrl";
import { AFFILIATE_ENABLED } from "@/lib/features";

// Used only if the CMS-managed /cms/footer fetch fails or returns nothing,
// so a backend hiccup never blanks the footer - see the useEffect below.
const FALLBACK_FOOTER_SECTIONS: CmsFooterSection[] = [
  {
    id: -1,
    title: "Support",
    links: [
      { id: -1, label: "Help Centre", url: "/help-centre", open_in_new_tab: false },
      { id: -2, label: "Contact Us", url: "/contact", open_in_new_tab: false },
      { id: -3, label: "Cancellation Policy", url: "/cancellation-policy", open_in_new_tab: false },
      { id: -4, label: "Privacy Policy", url: "/privacy-policy", open_in_new_tab: false },
      { id: -5, label: "Terms & Conditions", url: "/terms", open_in_new_tab: false },
    ],
  },
  {
    id: -2,
    title: "Our Company",
    links: [
      { id: -6, label: "About Us", url: "/about", open_in_new_tab: false },
      { id: -7, label: "Blog & Travel Guides", url: "/blogs", open_in_new_tab: false },
      { id: -8, label: "Explore Destinations", url: "/destinations", open_in_new_tab: false },
      { id: -9, label: "All Tours", url: "/tours", open_in_new_tab: false },
      { id: -10, label: "Special Deals", url: "/deals", open_in_new_tab: false },
    ],
  },
  {
    id: -3,
    title: "Portals",
    links: [
      { id: -11, label: "Traveller Login", url: "/login", open_in_new_tab: false },
      { id: -12, label: "Agent Portal", url: "/agent-portal", open_in_new_tab: false },
      { id: -13, label: "Supplier Portal", url: "/supplier-portal", open_in_new_tab: false },
      { id: -14, label: "Affiliate Portal", url: "/affiliate-portal", open_in_new_tab: false },
    ],
  },
];

const FOOTER_COUNTRY_ORDER = new Map<string, number>(
  PUBLIC_HEADER_COUNTRY_CODES.map((countryCode, index) => [countryCode, index]),
);

function normalizeFooterSections(
  sections: CmsFooterSection[],
): CmsFooterSection[] {
  const source =
    !sections || !sections.length ? FALLBACK_FOOTER_SECTIONS : sections;
  return source.map((section) => ({
    ...section,
    links: section.links.filter(
      (link) =>
        AFFILIATE_ENABLED ||
        (!link.url.toLowerCase().includes("affiliate") &&
          !link.label.toLowerCase().includes("affiliate")),
    ),
  }));
}

const UNSAFE_SETTING_MARKERS =
  /<\/?script|javascript:|document\.|window\.|innerhtml|on(?:error|load)\s*=/i;

function safePublicText(
  value: string | undefined,
  fallback: string,
  maxLength: number,
) {
  const normalized = (value || "").trim();
  if (
    !normalized ||
    normalized.length > maxLength ||
    UNSAFE_SETTING_MARKERS.test(normalized)
  ) {
    return fallback;
  }
  return normalized;
}

type PortalFooterContent = {
  site_name?: string;
  description?: string;
  sections?: { title?: string; link_lines?: string }[];
  partner_links?: { label?: string; url?: string }[];
  facebook?: string; instagram?: string; youtube?: string; whatsapp?: string; twitter?: string; linkedin?: string;
  tiktok?: string;
};

function portalSections(value?: PortalFooterContent["sections"]): CmsFooterSection[] | null {
  if (!value?.length) return null;
  const sections = value.map((section, sectionIndex) => ({
    id: -(sectionIndex + 100),
    title: section.title?.trim() || "Links",
    links: (section.link_lines || "").split("\n").map((line, linkIndex) => {
      const [label, ...urlParts] = line.split("|");
      return { id: -((sectionIndex + 100) * 100 + linkIndex), label: label?.trim() || "Link", url: urlParts.join("|").trim() || "/", open_in_new_tab: false };
    }).filter((link) => link.label && link.url),
  })).filter((section) => section.links.length);
  return sections.length ? sections : null;
}

export default function PublicFooter({ contentBlockKey }: { contentBlockKey?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { settings } = usePublicSettings();
  const { code, symbol, currencies, setCode, forced, countryCode, setCountry } =
    useCurrency();

  const [countries, setCountries] = useState<PublicCountry[]>([]);
  const [menuCountries, setMenuCountries] = useState<PublicCountry[]>([]);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [footerSections, setFooterSections] = useState<CmsFooterSection[]>(
    normalizeFooterSections(FALLBACK_FOOTER_SECTIONS),
  );
  // Do not send visitors to generic social-network homepages while the CMS
  // handles are unconfigured. Icons appear only for real configured links.
  const [socialLinks, setSocialLinks] = useState<SocialLinksBlock>({});
  const [portalContent, setPortalContent] = useState<PortalFooterContent | null>(null);

  // Country catalogue pages intentionally finish after their results and do
  // not repeat the marketing footer. Match only a real public-country slug,
  // so ordinary tour detail routes (/tours/{country}/{tour}) keep the footer.
  const countryTourSlug = useMemo(() => {
    const match = pathname.match(/^\/tours\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]).toLowerCase() : null;
  }, [pathname]);
  const isCountryTourListing = Boolean(
    countryTourSlug &&
      countries.some((country) => slugifyTourSegment(country.country_name) === countryTourSlug),
  );

  const currencyRef = useRef<HTMLDivElement>(null);
  const countryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetchPublicCountries(true)
      .then((items) => {
        if (active) setCountries(items);
      })
      .catch(() => {
        /* Fixed fallback list remains available. */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!contentBlockKey) { setPortalContent(null); return; }
    let active = true;
    fetchContentBlock<PortalFooterContent>(contentBlockKey)
      .then((res) => { if (active && res?.data && Object.keys(res.data).length) setPortalContent(res.data); })
      .catch(() => {});
    return () => { active = false; };
  }, [contentBlockKey]);

  useEffect(() => {
    let active = true;
    fetchFooterSections()
      .then((sections) => {
        if (active && sections.length > 0) {
          setFooterSections(normalizeFooterSections(sections));
        }
      })
      .catch(() => {
        /* Fixed fallback list remains available. */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchContentBlock<SocialLinksBlock>("social_links")
      .then((res) => {
        if (active && res?.data) {
          setSocialLinks((prev) => ({ ...prev, ...res.data }));
        }
      })
      .catch(() => {
        /* Generic placeholder URLs remain available. */
      });
    return () => {
      active = false;
    };
  }, []);

  // Click outside to close dropdowns
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        currencyRef.current &&
        !currencyRef.current.contains(e.target as Node)
      ) {
        setCurrencyOpen(false);
      }
      if (
        countryRef.current &&
        !countryRef.current.contains(e.target as Node)
      ) {
        setCountryOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const countryOptions = useMemo(() => {
    if (countries.length) {
      return countries
        .sort(
          (a, b) =>
            (FOOTER_COUNTRY_ORDER.get(a.country_code.toUpperCase()) ?? 10000) -
              (FOOTER_COUNTRY_ORDER.get(b.country_code.toUpperCase()) ?? 10000) ||
            a.country_name.localeCompare(b.country_name),
        )
        .map((item) => ({
          code: item.country_code,
          name: item.country_name.toUpperCase(),
          currencyCode: item.currency_code,
        }));
    }
    return [
      { code: "IN", name: "INDIA", currencyCode: "INR" },
      { code: "US", name: "UNITED STATES", currencyCode: "USD" },
      { code: "GB", name: "UNITED KINGDOM", currencyCode: "GBP" },
    ];
  }, [countries]);
  useEffect(() => {
    if (!currencyOpen) return;
    let active = true;
    fetchPublicCountries(false, true)
      .then(items => { if (active) setMenuCountries(items); })
      .catch(() => { if (active) setMenuCountries([]); });
    return () => { active = false; };
  }, [currencyOpen]);

  const footerCurrencies = useMemo(
    () => {
      const activeCurrencyCodes = new Set(
        menuCountries.map((country) => country.currency_code?.toUpperCase()).filter(Boolean),
      );
      return currencies.filter((currency) => activeCurrencyCodes.has(currency.code.toUpperCase()));
    },
    [menuCountries, currencies],
  );
  const countryName =
    countryOptions.find((item) => item.code === countryCode)?.name ||
    countryCode ||
    "INDIA";

  const portalFooterSections = portalSections(portalContent?.sections);
  const isPartnerFooter = contentBlockKey === "agent_portal_footer" || contentBlockKey === "supplier_portal_footer" || contentBlockKey === "affiliate_portal_footer";
  // Agent, supplier and affiliate pages retain the public Company/Login
  // columns. Their own CMS block controls only the policy/contact column.
  const activeFooterSections = isPartnerFooter ? footerSections : portalFooterSections ?? footerSections;
  // Partner landing pages use one dedicated legal/contact column instead of
  // duplicating the generic traveller Support section.
  const displayedFooterSections = isPartnerFooter
    ? activeFooterSections.filter((section) => section.title.trim().toLowerCase() !== "support")
    : activeFooterSections;
  const defaultPartnerPolicyLinks = contentBlockKey === "supplier_portal_footer"
    ? [
        { label: "Supplier Terms & Conditions", href: "/supplier-terms" },
        { label: "Supplier Privacy Policy", href: "/supplier-privacy" },
        { label: "Contact Us", href: "/supplier-contact" },
      ]
    : [
        { label: contentBlockKey === "affiliate_portal_footer" ? "Affiliate Terms & Conditions" : "Agent & Affiliate Terms & Conditions", href: "/partner-terms" },
        { label: contentBlockKey === "affiliate_portal_footer" ? "Affiliate Privacy Policy" : "Agent & Affiliate Privacy Policy", href: "/partner-privacy" },
        { label: "Contact Us", href: contentBlockKey === "agent_portal_footer" ? "/agent-contact" : "/contact" },
      ];
  const configuredPartnerLinks = portalContent?.partner_links
    ?.map((link) => ({ label: link.label?.trim() || "", href: link.url?.trim() || "" }))
    .filter((link) => link.label && link.href) || [];
  const partnerPolicyLinks = configuredPartnerLinks.length ? configuredPartnerLinks : defaultPartnerPolicyLinks;
  // Partner portal footers intentionally share the public site's social
  // channels. Their CMS footer block controls only its copy/link columns,
  // so blank portal fields can never hide the configured public icons.
  const activeSocialLinks = isPartnerFooter ? socialLinks : portalContent ? { ...socialLinks, ...portalContent } : socialLinks;
  const siteName = safePublicText(
    (!isPartnerFooter ? portalContent?.site_name : "") || settings.site_name || settings.app_name,
    "Tourvaa",
    80,
  );
  const tagline = safePublicText(
    (!isPartnerFooter ? portalContent?.description : "") || settings.site_tagline || settings.footer_description,
    "Explore more, travel better, and create memories with Tourvaa.",
    500,
  );

  if (isCountryTourListing) return null;

  return (
    <footer className="w-full bg-pub-primary text-white pt-12 sm:pt-16 pb-8 sm:pb-10 transition-colors">
      <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 min-[320px]:grid-cols-2 sm:gap-x-10 sm:gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(360px,1fr)] lg:gap-14 xl:gap-20">
          {/* The CMS menu area is always independent from Tourvaa's utility
              column: three menu columns on desktop, then additional CMS
              sections wrap beneath them without shifting the right panel. */}
          <div className="contents lg:grid lg:grid-cols-3 lg:gap-x-8 lg:gap-y-10 xl:gap-x-12">
          {displayedFooterSections.map((section) => (
            <nav key={section.id} aria-label={`${section.title} footer links`} className="min-w-0">
              <h3 className="mb-3 text-lg font-bold tracking-tight text-white sm:mb-4 sm:text-xl">
                {section.title}
              </h3>
              <ul className="space-y-2 sm:space-y-3">
                {section.links.map((link) => (
                  <li key={link.id}>
                    <Link
                      href={link.url}
                      target={link.open_in_new_tab ? "_blank" : undefined}
                      rel={link.open_in_new_tab ? "noreferrer" : undefined}
                      className="group flex items-start gap-2 text-sm text-slate-300 transition-colors hover:text-white"
                    >
                      <span className="text-slate-400 group-hover:text-white transition-colors">
                        •
                      </span>
                      <span className="min-w-0 break-words">{link.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          {isPartnerFooter && <nav aria-label="Partner legal policies" className="min-w-0">
            <h3 className="mb-4 text-lg font-bold text-white sm:text-xl">Partner policies</h3>
            <ul className="space-y-3 text-xs text-slate-300 sm:text-sm">
              {partnerPolicyLinks.map(({ label, href }) => <li key={href}><Link className="hover:text-white hover:underline" href={href}>{label}</Link></li>)}
            </ul>
          </nav>}
          </div>

          {/* Fixed right column: CMS menu additions cannot move this block. */}
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:justify-between lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0 xl:pl-14">
            <div className="min-w-0 border-t border-white/10 pt-7 min-[320px]:border-t-0 min-[320px]:pt-0 lg:border-t-0 lg:pt-0">
              <h3 className="text-lg sm:text-xl font-bold text-white mb-2 sm:mb-3 tracking-tight">
                {siteName}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300/85 leading-relaxed max-w-sm mb-6">
                {tagline}
              </p>

              {/* Currency & Country Selectors */}
              <div className="mb-6 max-w-[190px]">
                {/* Currency Selector Pill */}
                <div ref={currencyRef} className="relative">
                  <button
                    type="button"
                    onClick={() => !forced && setCurrencyOpen((prev) => !prev)}
                    className="w-full rounded-xl bg-white px-3.5 sm:px-4 py-2 text-slate-900 flex items-center justify-between text-xs sm:text-sm font-bold shadow-xs focus:outline-none hover:bg-slate-50 transition cursor-pointer"
                  >
                    <span className="truncate">
                      {symbol || "₹"} {code || "INR"}
                    </span>
                    <ChevronDown
                      size={15}
                      className={`text-pub-accent font-black shrink-0 transition-transform ${
                        currencyOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {currencyOpen && !forced && (
                    <div className="absolute bottom-[calc(100%+6px)] left-0 z-50 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Select Currency
                      </div>
                      <div className="mt-1 max-h-48 overflow-y-auto space-y-0.5 no-scrollbar">
                        {footerCurrencies.length ? (
                          footerCurrencies.map((item) => (
                            <button
                              key={item.code}
                              type="button"
                              onClick={() => {
                                setCode(item.code);
                                setCurrencyOpen(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                                item.code === code
                                  ? "bg-pub-accent/10 text-pub-accent font-bold"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <span>{item.code}</span>
                              <span className="text-slate-400 font-normal">
                                {item.symbol}
                              </span>
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCurrencyOpen(false)}
                            className="w-full rounded-lg px-2.5 py-1.5 text-xs text-left font-semibold text-slate-700"
                          >
                            INR (₹)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {false && <><div ref={countryRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setCountryOpen((prev) => !prev)}
                    className="w-full rounded-xl bg-white px-3.5 sm:px-4 py-2 text-slate-900 flex items-center justify-between text-xs sm:text-sm font-bold shadow-xs focus:outline-none hover:bg-slate-50 transition cursor-pointer"
                  >
                    <span className="truncate">{countryName}</span>
                    <ChevronDown
                      size={15}
                      className={`text-pub-accent font-black shrink-0 transition-transform ${
                        countryOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {countryOpen && (
                    <div className="absolute bottom-[calc(100%+6px)] right-0 z-50 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Select Country
                      </div>
                      <div className="mt-1 max-h-48 overflow-y-auto space-y-0.5 no-scrollbar">
                        {countryOptions.map((item) => (
                          <button
                            key={item.code}
                            type="button"
                            onClick={() => {
                              void setCountry(item.code, item.currencyCode);
                              setCountryOpen(false);
                              router.push(destinationUrl(item.name));
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                              item.code === countryCode
                                ? "bg-pub-accent/10 text-pub-accent font-bold"
                                : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span>{item.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div></>}
              </div>
            </div>

            {/* Social Media Icons */}
            <div className="col-span-full flex flex-wrap items-center justify-center gap-2 text-white/90 sm:gap-3 lg:col-auto lg:justify-start">
              {activeSocialLinks.facebook && <a
                href={activeSocialLinks.facebook}
                target="_blank"
                rel="noreferrer"
                aria-label="Facebook"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaFacebookF size={16} />
              </a>}
              {activeSocialLinks.instagram && <a
                href={activeSocialLinks.instagram}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaInstagram size={16} />
              </a>}
              {activeSocialLinks.youtube && <a
                href={activeSocialLinks.youtube}
                target="_blank"
                rel="noreferrer"
                aria-label="YouTube"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaYoutube size={16} />
              </a>}
              {activeSocialLinks.whatsapp && <a
                href={activeSocialLinks.whatsapp}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaWhatsapp size={16} />
              </a>}
              {activeSocialLinks.twitter && <a
                href={activeSocialLinks.twitter}
                target="_blank"
                rel="noreferrer"
                aria-label="X Twitter"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaXTwitter size={16} />
              </a>}
              {activeSocialLinks.linkedin && <a
                href={activeSocialLinks.linkedin}
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaLinkedinIn size={16} />
              </a>}
              {activeSocialLinks.tiktok && <a
                href={activeSocialLinks.tiktok}
                target="_blank"
                rel="noreferrer"
                aria-label="TikTok"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 hover:text-white"
              >
                <FaTiktok size={16} />
              </a>}
            </div>
          </div>
        </div>

        {/* Bottom Copyright Text */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-2 border-t border-white/10 pt-6 text-center text-xs text-white sm:mt-12">
          {/* Keep an explicit light text colour because generic paragraph
              styles otherwise render footer copy near-black. */}
          <p className="text-white">
            Copyright © {new Date().getFullYear()} by Tourvaa Private Limited -
            All Right Reserved
          </p>
          <span aria-hidden="true" className="hidden h-4 w-px bg-white/35 sm:block" />
          <a
            href="https://ayatiworks.com/"
            target="_blank"
            rel="noreferrer"
            aria-label="Visit Ayatiworks"
            className="inline-flex transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-pub-primary"
          >
            {/* The Ayatiworks mark is supplied in the public asset folder. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- static partner brand asset */}
            <span className="block h-6 w-[50px] shrink-0 overflow-hidden" aria-hidden="true">
              <img
                src="/ayati-logo.png"
                alt=""
                className="block h-[50px] w-[50px] max-w-none -translate-y-[13px] brightness-0 invert"
              />
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
