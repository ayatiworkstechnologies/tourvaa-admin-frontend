"use client";

import LegalPageEditor from "./LegalPageEditor";
import type { PartnerPolicyPage } from "@/lib/cms/legalPages";

export default function PartnerLegalPageEditor({ page }: { page: PartnerPolicyPage }) {
  return <LegalPageEditor page={page} />;
}
