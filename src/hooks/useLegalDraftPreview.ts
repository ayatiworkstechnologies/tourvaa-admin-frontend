"use client";

import { useEffect, useState } from "react";
import { type LegalClause } from "@/lib/cms/legalBody";
import { legalPreviewMessage, type CmsRichTextPage } from "@/lib/cms/legalPages";

export function useCmsRichTextDraftPreview(page: CmsRichTextPage) {
  const [draft, setDraft] = useState<{
    page: CmsRichTextPage;
    items: LegalClause[] | null;
    header?: { title: string; subtitle: string };
  } | null>(null);

  useEffect(() => {
    if (window.parent === window || new URLSearchParams(window.location.search).get("cms_preview") !== page) return;
    const type = legalPreviewMessage(page);
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent
        || event.data?.type !== type) return;
      const data: unknown = event.data.data;
      const header = event.data.header;
      const items = Array.isArray(data) ? data.flatMap((item: unknown): LegalClause[] => {
        if (!item || typeof item !== "object") return [];
        const { title, body } = item as Record<string, unknown>;
        return [{ title: typeof title === "string" ? title : "", body: typeof body === "string" ? body : "" }];
      }) : null;
      if (items === null && page !== "help-centre") return;
      setDraft({
        page, items,
        header: page === "help-centre" && typeof header?.title === "string" && typeof header?.subtitle === "string"
          ? { title: header.title, subtitle: header.subtitle } : undefined,
      });
    };
    window.addEventListener("message", receive);
    window.parent.postMessage(`${type}:ready`, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, [page]);

  return draft?.page === page ? draft : null;
}

export function useLegalDraftPreview(page: CmsRichTextPage) {
  return useCmsRichTextDraftPreview(page)?.items ?? null;
}
