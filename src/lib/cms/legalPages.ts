export const LEGAL_PAGES = {
  terms: { tab: "terms-page", block: "terms_page", path: "/terms", preview: "Live Terms & Conditions page" },
  privacy: { tab: "privacy-page", block: "privacy_page", path: "/privacy-policy", preview: "Live Privacy Policy page" },
  cookie: { tab: "cookie-page", block: "cookie_page", path: "/cookie-policy", preview: "Live Cookie Policy page" },
  "partner-terms": { tab: "partner-terms", block: "partner_terms", path: "/partner-terms", preview: "Legal page preview" },
  "partner-privacy": { tab: "partner-privacy", block: "partner_privacy", path: "/partner-privacy", preview: "Legal page preview" },
  "supplier-terms": { tab: "supplier-terms", block: "supplier_terms", path: "/supplier-terms", preview: "Legal page preview" },
  "supplier-privacy": { tab: "supplier-privacy", block: "supplier_privacy", path: "/supplier-privacy", preview: "Legal page preview" },
} as const;

export type LegalPage = keyof typeof LEGAL_PAGES;
export type CmsRichTextPage = LegalPage | "help-centre";
export type PartnerPolicyPage = Exclude<LegalPage, "terms" | "privacy" | "cookie">;

export type LegalPolicyMetadata = { support_title?: string; support_message?: string; support_label?: string; support_link?: string; last_updated?: string; policy_version?: string };

const policyDateFormat = new Intl.DateTimeFormat("en-NZ", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

export function legalPolicyMetadata(data: LegalPolicyMetadata) {
  const value = data.last_updated;
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`) : null;
  return {
    support: data,
    lastUpdated: date && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
      ? policyDateFormat.format(date) : undefined,
    policyVersion: typeof data.policy_version === "string" ? data.policy_version.trim() || undefined : undefined,
  };
}

export function legalPreviewMessage(page: CmsRichTextPage) {
  return `tourvaa:legal-draft:${page}`;
}
