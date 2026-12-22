import { createElement, Fragment, type ReactNode } from "react";
import { LEGAL_BODY_STYLES, readLegalBody, type LegalNode } from "@/lib/cms/legalBody";

function renderNodes(nodes: LegalNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (typeof node === "string") return <Fragment key={index}>{node}</Fragment>;
    const props = { key: index, ...(node.href ? { href: node.href } : {}) };
    return node.tag === "br"
      ? createElement(node.tag, props)
      : createElement(node.tag, props, renderNodes(node.children));
  });
}

export default function LegalBody({ value }: { value: string }) {
  return <div className={LEGAL_BODY_STYLES}>{renderNodes(readLegalBody(value))}</div>;
}
