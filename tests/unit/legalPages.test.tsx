import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import TermsPage from "@/app/(public)/terms/page";
import PrivacyPage from "@/app/(public)/privacy-policy/page";
import CookiePolicyPage from "@/app/(public)/cookie-policy/page";
import PartnerTerms from "@/app/(public)/partner-terms/page";
import PartnerPrivacy from "@/app/(public)/partner-privacy/page";
import SupplierTerms from "@/app/(public)/supplier-terms/page";
import SupplierPrivacy from "@/app/(public)/supplier-privacy/page";
import { writeLegalBody } from "@/lib/cms/legalBody";
import { LEGAL_PAGES, legalPreviewMessage, type LegalPage } from "@/lib/cms/legalPages";

const { blocks } = vi.hoisted(() => ({ blocks: new Map<string, unknown>() }));
vi.mock("@/hooks/useContentBlock", () => ({
  useContentBlock: (key: string, fallback: unknown) => blocks.get(key) ?? fallback,
}));
vi.mock("@/providers/AuthProvider", () => ({ useAuthContext: () => ({ isLoggedIn: false, user: null }) }));

const routes = [
  ["terms", TermsPage, "cancellation-terms"],
  ["privacy", PrivacyPage, "cancellation-policy-0"],
  ["cookie", CookiePolicyPage, "cancellation-policy-0"],
  ["partner-terms", PartnerTerms, "section-1"],
  ["partner-privacy", PartnerPrivacy, "section-1"],
  ["supplier-terms", SupplierTerms, "section-1"],
  ["supplier-privacy", SupplierPrivacy, "section-1"],
] as const;

const scrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
});
afterAll(() => {
  if (scrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", scrollTo);
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
});

afterEach(() => {
  cleanup();
  blocks.clear();
  vi.restoreAllMocks();
  history.replaceState(null, "", "/");
});

describe("Published legal pages and draft previews", () => {
  it.each(routes)("%s renders the edited support callout", (page, Page) => {
    const { block } = LEGAL_PAGES[page];
    blocks.set(block + "_hero", {
      support_title: "Talk to the policy team",
      support_message: "Request an explanation of a clause.",
      support_label: "Ask a question",
      support_link: "/contact?topic=policy",
    });
    blocks.set(block + "_sections", { items: [{ title: "Policy", body: "Published content" }] });
    render(<Page />);
    expect(screen.getByText("Talk to the policy team")).toBeInTheDocument();
    expect(screen.getByText("Request an explanation of a clause.")).toBeInTheDocument();
    expect(screen.getByText("Ask a question").closest("a")).toHaveAttribute("href", "/contact?topic=policy");
  });

  it.each([
    ...routes.map(([page, Page]) => [LEGAL_PAGES[page].block, Page] as const),
  ])("%s shows its saved policy date and version", (block, Page) => {
    blocks.set(`${block}_hero`, { last_updated: "2026-12-17", policy_version: "2.5.1" });
    blocks.set(`${block}_sections`, { items: [{ title: "Clause", body: "Published clause" }] });
    render(<Page />);
    expect(screen.getByText("Last Updated: 17 December 2026")).toBeInTheDocument();
    expect(screen.getByText("Version 2.5.1 (Active)")).toBeInTheDocument();
  });

  it("retains the default badges for a public page without saved metadata", () => {
    blocks.set("privacy_page_sections", { items: [{ title: "Clause", body: "Published privacy clause" }] });
    render(<PrivacyPage />);
    expect(screen.getByText("Last Updated: September 2026")).toBeInTheDocument();
    expect(screen.getByText("Version 2.4 (Active)")).toBeInTheDocument();
  });

  it.each(routes.slice(3))("%s keeps its own contact when displaying general clauses", (page, Page) => {
    const general = LEGAL_PAGES[page.endsWith("terms") ? "terms" : "privacy"].block;
    blocks.set(general + "_sections", { items: [{ title: "General clause", body: "General content" }] });
    blocks.set(general + "_hero", { support_link: "/general-contact", policy_version: "2.0" });
    blocks.set(LEGAL_PAGES[page].block + "_hero", {
      support_title: "Partner assistance", support_label: "Contact our team",
      support_link: "/partner-contact", support_message: "Ask about your agreement.", policy_version: "9.0",
    });
    render(<Page />);
    expect(screen.getByText("General content")).toBeInTheDocument();
    expect(screen.getByText("Version 2.0 (Active)")).toBeInTheDocument();
    expect(screen.getByText("Partner assistance")).toBeInTheDocument();
    expect(screen.getByText("Ask about your agreement.")).toBeInTheDocument();
    expect(screen.getByText("Contact our team").closest("a")).toHaveAttribute("href", "/partner-contact");
  });

  it("does not label fallback customer clauses with a supplier policy version", () => {
    blocks.set("supplier_privacy_hero", { policy_version: "9.0" });
    blocks.set("privacy_page_sections", { items: [{ title: "Clause", body: "Published privacy clause" }] });
    render(<SupplierPrivacy />);
    expect(screen.queryByText("Version 9.0 (Active)")).toBeNull();
    expect(screen.getByText("Version 2.4 (Active)")).toBeInTheDocument();
  });

  it.each(routes)("%s renders its own clauses with the existing section anchor", (page, Page, anchor) => {
    const config = LEGAL_PAGES[page];
    blocks.set(`${config.block}_sections`, { items: [{
      title: "Cancellation Policy",
      body: writeLegalBody([{ tag: "ul", children: [{ tag: "li", children: [
        { tag: "a", href: "/contact", children: [`Contact for ${page}`] },
      ] }] }]),
    }, { title: "Legacy clause", body: "First paragraph\nSecond paragraph" }] });
    const { container } = render(<Page />);
    expect(container.querySelector(`section#${anchor} ul li a`)).toHaveTextContent(`Contact for ${page}`);
    expect(screen.getByRole("button", { name: /Cancellation Policy/ })).toBeInTheDocument();
    expect(screen.getByText("First paragraph").tagName).toBe("P");
    expect(screen.getByText("Second paragraph").tagName).toBe("P");
  });

  it.each(routes)("%s accepts a draft only for its own CMS preview frame", (page, Page) => {
    const config = LEGAL_PAGES[page];
    blocks.set(`${config.block}_sections`, { items: [{ title: "Published", body: "Published body" }] });
    history.replaceState(null, "", `${config.path}?cms_preview=${page}`);
    const frame = document.createElement("iframe");
    document.body.append(frame);
    try {
      const parent = frame.contentWindow!;
      vi.spyOn(window, "parent", "get").mockReturnValue(parent);
      const ready = vi.spyOn(parent, "postMessage").mockImplementation(() => {});
      const view = render(<Page />);
      expect(ready).toHaveBeenCalledWith(`${legalPreviewMessage(page)}:ready`, location.origin);
      const other: LegalPage = page === "terms" ? "privacy" : "terms";
      const send = (type: string, source: Window) => fireEvent(window, new MessageEvent("message", {
        source,
        origin: location.origin,
        data: { type, data: [{ title: "Draft", body: "Draft body" }] },
      }));
      send(legalPreviewMessage(other), parent);
      send(legalPreviewMessage(page), window);
      expect(screen.getByText("Published body")).toBeInTheDocument();
      send(legalPreviewMessage(page), parent);
      expect(screen.getByText("Draft body")).toBeInTheDocument();
      view.unmount();
      vi.restoreAllMocks();
      render(<Page />);
      expect(screen.getByText("Published body")).toBeInTheDocument();
    } finally {
      frame.remove();
    }
  });
});
