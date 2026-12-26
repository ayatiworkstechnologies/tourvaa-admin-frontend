"use client";

import { useMemo, useState } from "react";
import { CONTENT_BLOCK_TABS, ContentBlockPanel } from "@/app/admin/cms/cmsShared";
import PageEditor from "./PageEditor";

const copy = CONTENT_BLOCK_TABS.find(tab => tab.blockKey === "tour_deals_page");

export default function DealsPageEditor() {
  const [data, setData] = useState<Record<string, string>>();
  const message = useMemo(() => ({ type: "tourvaa:deals-preview", data }), [data]);
  return <PageEditor
    sections={[{
      key: "copy", label: "Tour Deals", keepMounted: true,
      render: onChanged => copy && <ContentBlockPanel tab={copy} useDraft onChanged={onChanged} onValuesPreview={setData} />,
    }]}
    previewTitle="Tour Deals preview"
    previewSrc={() => "/deals?cms_preview=deals"}
    previewMessage={message}
  />;
}
