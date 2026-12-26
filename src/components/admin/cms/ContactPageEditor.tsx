"use client";

import { useCallback, useMemo, useState } from "react";
import { CONTENT_BLOCK_TABS, ContentBlockPanel, type ContentBlockTabConfig } from "@/app/admin/cms/cmsShared";
import PageEditor, { type PageEditorSection } from "./PageEditor";

const anchors: Record<string, string> = {
  support: "help-cards", channels: "contact-form-section",
  faqs: "faqs", partners: "contact-partners", offices: "offices",
};

const channels = CONTENT_BLOCK_TABS.find(tab => tab.key === "contact-page-channels")!;
const form = CONTENT_BLOCK_TABS.find(tab => tab.key === "contact-page-form")!;
const combined: ContentBlockTabConfig = {
  key: "contact-page-inquiry",
  blockKey: "contact_page_inquiry",
  label: "Contact Channels & Message Form",
  fields: [
    ...channels.fields.map((field, i) => i ? field : { ...field, group: "Contact Channels" }),
    ...form.fields.map((field, i) => ({
      ...field, key: "form_" + field.key, group: i ? field.group : "Message Form",
    })),
  ],
};

// The Contact Us page top to bottom - one entry per visible section.
const CONTACT_SECTIONS: PageEditorSection[] = [
  { key: "hero", label: "Hero Banner", tabs: ["contact-page-hero"] },
  { key: "support", label: "Support Cards", tabs: ["contact-page-support-cards"] },
  { key: "channels", label: "Contact Channels", tabs: ["contact-page-channels"] },
  { key: "faqs", label: "FAQs", tabs: ["contact-page-faqs"] },
  { key: "partners", label: "Partner Cards", tabs: ["contact-page-partners"] },
  { key: "offices", label: "Our Offices", tabs: ["contact-page-offices"] },
];

export default function ContactPageEditor({
  previewTitle = "Live Contact page",
  previewSrc = "/contact",
}: {
  previewTitle?: string;
  previewSrc?: string;
}) {
  const [active, setActive] = useState("hero");
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const select = useCallback((key: string) => {
    if (key !== active) setDraft(null);
    setActive(key);
  }, [active]);
  const tabKey = CONTACT_SECTIONS.find(section => section.key === active)?.tabs?.[0];
  const tab = active === "channels" ? combined : CONTENT_BLOCK_TABS.find(item => item.key === tabKey);
  const previewMessage = useMemo(() => {
    if (!tab || !draft) return undefined;
    const data: Record<string, unknown> = { ...draft };
    if (draft.items) data.items = JSON.parse(draft.items);
    return { type: "tourvaa:contact:" + tab.blockKey, data };
  }, [draft, tab]);

  if (previewSrc !== "/contact") {
    return <PageEditor sections={CONTACT_SECTIONS}
      previewTitle={previewTitle} previewSrc={() => previewSrc} />;
  }
  const sections = CONTACT_SECTIONS.map(section => section.key === "channels" ? { ...section, label: "Channels & Form" } : section)
    .map(section => section.key !== active || !tab ? section : {
    ...section,
    render: (refresh: () => void) => (
      <ContentBlockPanel key={tab.key} tab={tab} onChanged={refresh} onValuesPreview={setDraft} />
    ),
  });
  return <PageEditor sections={sections} active={active} onActiveChange={select} previewTitle={previewTitle}
    previewSrc={() => `${previewSrc}?cms_preview=${tab?.blockKey ?? ""}${anchors[active] ? "#" + anchors[active] : ""}`}
    previewMessage={previewMessage} />;
}
