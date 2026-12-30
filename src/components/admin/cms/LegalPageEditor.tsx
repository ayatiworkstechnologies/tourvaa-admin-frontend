"use client";

import { useMemo, useState } from "react";
import { CONTENT_BLOCK_TABS, ContentBlockPanel } from "@/app/admin/cms/cmsShared";
import { type LegalClause } from "@/lib/cms/legalBody";
import { LEGAL_PAGES, legalPreviewMessage, type LegalPage } from "@/lib/cms/legalPages";
import PageEditor from "./PageEditor";

export default function LegalPageEditor({ page }: { page: LegalPage }) {
  return <LegalPagePanels key={page} page={page} />;
}

function LegalPagePanels({ page }: { page: LegalPage }) {
  const config = LEGAL_PAGES[page];
  const clauses = CONTENT_BLOCK_TABS.find((tab) => tab.blockKey === `${config.block}_sections`);
  const [draft, setDraft] = useState<LegalClause[] | null>(null);
  const message = useMemo(() => draft && { type: legalPreviewMessage(page), data: draft }, [draft, page]);

  return (
    <PageEditor
      sections={[
        { key: "header", label: "Page Header & Contact Banner", tabs: [`${config.tab}-hero`] },
        {
          key: "clauses", label: "Clauses / Sections", keepMounted: true,
          render: (onChanged) => clauses && <ContentBlockPanel tab={clauses} onChanged={onChanged} onRecordsPreview={setDraft} />,
        },
      ]}
      previewTitle={config.preview}
      previewSrc={() => `${config.path}?cms_preview=${page}`}
      previewMessage={message ?? undefined}
    />
  );
}
