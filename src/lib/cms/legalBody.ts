const PREFIX = "tourvaa-rich-text-v1:";
const TAGS = ["p", "h2", "h3", "ul", "ol", "li", "br", "strong", "em", "u", "a",
  "table", "thead", "tbody", "tr", "td", "th"] as const;
type Tag = typeof TAGS[number];
export type LegalNode = string | { tag: Tag; children: LegalNode[]; href?: string };
export type LegalClause = { title?: string; body?: string };

export function legalLink(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const url = value.trim();
  if (/[\u0000-\u001f\u007f\\]/.test(url)) return;
  if (/^\/(?!\/)|^#|^mailto:[^\s]+$/i.test(url)) return url;
  if (!/^https?:\/\//i.test(url)) return;
  try {
    return new URL(url).href;
  } catch {
    return;
  }
}

function validateNodes(value: unknown, depth = 0): LegalNode[] {
  if (!Array.isArray(value) || depth > 32) return [];
  return value.flatMap((item): LegalNode[] => {
    if (typeof item === "string") return [item];
    if (!item || typeof item !== "object") return [];
    const { tag, children, href } = item;
    if (!TAGS.includes(tag)) return [];
    const safeChildren = tag === "br" ? [] : validateNodes(children, depth + 1);
    if (tag === "a") {
      const link = legalLink(href);
      return link ? [{ tag, children: safeChildren, href: link }] : safeChildren;
    }
    return [{ tag, children: safeChildren }];
  });
}

export function readLegalBody(value: string): LegalNode[] {
  if (value.startsWith(PREFIX)) {
    try {
      const nodes: unknown = JSON.parse(value.slice(PREFIX.length));
      if (Array.isArray(nodes)) return validateNodes(nodes);
    } catch {
      // Preserve malformed or legacy literal text as text.
    }
  }
  return value.split("\n").filter(Boolean).map((line) => ({ tag: "p", children: [line] }));
}

export function writeLegalBody(nodes: LegalNode[]): string {
  return nodes.length ? PREFIX + JSON.stringify(validateNodes(nodes)) : "";
}

const EDITOR_TAGS: Record<string, Tag> = { DIV: "p", B: "strong", I: "em" };

export function readLegalEditor(root: ParentNode, depth = 0): LegalNode[] {
  if (depth > 32) return [];
  return Array.from(root.childNodes).flatMap((node): LegalNode[] => {
    if (node.nodeType === Node.TEXT_NODE) return [node.textContent ?? ""];
    if (!(node instanceof HTMLElement)) return [];
    const name = node.tagName;
    if (["SCRIPT", "STYLE", "TEMPLATE", "IFRAME", "OBJECT"].includes(name)) return [];
    const tag = EDITOR_TAGS[name] ?? (name.toLowerCase() as Tag);
    const children = readLegalEditor(node, depth + 1);
    if (!TAGS.includes(tag)) return children;
    if (tag === "a") {
      const href = legalLink(node.getAttribute("href"));
      return href ? [{ tag, href, children }] : children;
    }
    return [{ tag, children }];
  });
}

export function createLegalEditorContent(nodes: LegalNode[]): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const node of nodes) {
    if (typeof node === "string") {
      fragment.append(node);
      continue;
    }
    const element = document.createElement(node.tag);
    if (node.href) element.setAttribute("href", node.href);
    element.append(createLegalEditorContent(node.children));
    fragment.append(element);
  }
  return fragment;
}

export const LEGAL_BODY_STYLES = "min-w-0 break-words space-y-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-semibold [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:ps-6 [&_ol]:ps-6 [&_a]:text-sky-700 [&_a]:underline [&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_th]:bg-slate-100 [&_th]:text-left [&_th]:border [&_td]:border [&_th]:border-slate-200 [&_td]:border-slate-200 [&_td]:p-2 [&_th]:p-2 [&_td]:align-top [&_td]:wrap-anywhere [&_th]:wrap-anywhere";
