"use client";
import LegalPageLayout, { PolicySupportOverride, type LegalSection } from "@/components/public/LegalPageLayout";
import { useContentBlock } from "@/hooks/useContentBlock";
import TermsPage from "@/app/(public)/terms/page";
import PrivacyPage from "@/app/(public)/privacy-policy/page";
import LegalBody from "@/components/public/LegalBody";
import { useLegalDraftPreview } from "@/hooks/useLegalDraftPreview";
import type { LegalClause } from "@/lib/cms/legalBody";
import { LEGAL_PAGES, legalPolicyMetadata, type LegalPolicyMetadata, type PartnerPolicyPage } from "@/lib/cms/legalPages";

type Hero = LegalPolicyMetadata & { title?: string; subtitle?: string; intro?: string };
export default function PartnerLegalPage({ page, title }: { page: PartnerPolicyPage; title: string }) {
  const key = LEGAL_PAGES[page].block;
  const hero = useContentBlock<Hero>(`${key}_hero`, {});
  const block = useContentBlock<{ items?: LegalClause[] }>(`${key}_sections`, {});
  const draft = useLegalDraftPreview(page);
  const items = draft ?? block.items;
  if (!items?.length) return (
    <PolicySupportOverride.Provider value={hero}>
      <div className="bg-blue-50 px-4 py-3 text-center text-sm text-blue-900">
        The general Tourvaa policy is shown while the {title} is being prepared.
      </div>
      {page.endsWith("terms") ? <TermsPage /> : <PrivacyPage />}
    </PolicySupportOverride.Provider>
  );
  const sections: LegalSection[] = items.map((item, index) => ({
    id: `section-${index + 1}`, number: index + 1, label: item.title || `Section ${index + 1}`,
    body: <LegalBody value={item.body ?? ""} />,
  }));
  const { lastUpdated, policyVersion } = legalPolicyMetadata(hero);
  return <LegalPageLayout
    support={hero}
    showStandard={false}
    lastUpdated={lastUpdated ?? null}
    policyVersion={policyVersion ?? null}
    title={hero.title || title}
    subtitle={hero.subtitle || ""}
    intro={hero.intro}
    sections={sections}
  />;
}
