"use client";

import { useMemo, useState } from "react";
import { CONTENT_BLOCK_TABS, ContentBlockPanel } from "@/app/admin/cms/cmsShared";
import { legalPreviewMessage } from "@/lib/cms/legalPages";
import PageEditor from "./PageEditor";

const header = CONTENT_BLOCK_TABS.find((tab) => tab.key === "help-centre-page-hero");
const sections = CONTENT_BLOCK_TABS.find((tab) => tab.key === "help-centre-page-sections");

export default function HelpCentrePageEditor() {
  const [headerDraft, setHeaderDraft] = useState<Record<string, string>>();
  const [sectionsDraft, setSectionsDraft] = useState<Record<string, string>[]>();
  const message = useMemo(() => ({
    type: legalPreviewMessage("help-centre"),
    data: sectionsDraft,
    header: headerDraft,
  }), [headerDraft, sectionsDraft]);

  return (
    <PageEditor
      sections={[
        {
          key: "header", label: "Page Header", keepMounted: true,
          render: (onChanged) => header && (
            <ContentBlockPanel tab={header} useDraft onChanged={onChanged} onValuesPreview={setHeaderDraft} />
          ),
        },
        {
          key: "sections", label: "Content Sections", keepMounted: true,
          render: (onChanged) => sections && (
            <ContentBlockPanel tab={sections} useDraft onChanged={onChanged} onRecordsPreview={setSectionsDraft} />
          ),
        },
      ]}
      previewTitle="Help Centre preview"
      previewSrc={() => "/help-centre?cms_preview=help-centre"}
      previewMessage={message}
    />
  );
}
