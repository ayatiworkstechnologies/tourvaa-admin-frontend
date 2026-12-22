import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import HelpCentrePage from "@/app/(public)/help-centre/page";
import { writeLegalBody } from "@/lib/cms/legalBody";

const { blocks } = vi.hoisted(() => ({ blocks: new Map<string, unknown>() }));
vi.mock("@/hooks/useContentBlock", () => ({
  useContentBlock: (key: string, fallback: unknown) => blocks.get(key) ?? fallback,
}));

vi.mock("@/providers/AuthProvider", () => ({ useAuthContext: () => ({ isLoggedIn: false, user: null }) }));

const scrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
const scrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterAll(() => {
  if (scrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", scrollTo);
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  if (scrollIntoView) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scrollIntoView);
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});

afterEach(() => {
  cleanup();
  blocks.clear();
  history.replaceState(null, "", "/");
});

it("renders published Help Centre content in order and preserves article search and support", () => {
  blocks.set("help_centre_page_hero", { title: "Booking help", subtitle: "Help with your trip" });
  blocks.set("help_centre_page_sections", { items: [
    { title: "Before departure", body: writeLegalBody([
      { tag: "p", children: [{ tag: "strong", children: ["Check your itinerary"] }] },
      { tag: "ul", children: [{ tag: "li", children: [
        { tag: "a", href: "/contact", children: ["Ask a question"] },
      ] }] },
    ]) },
    { title: "After departure", body: "Get in touch" },
  ] });

  render(<HelpCentrePage />);
  expect(screen.getByRole("heading", { level: 1, name: "Booking help" })).toBeInTheDocument();
  expect(screen.getByText("Help with your trip")).toBeInTheDocument();
  const headings = screen.getAllByRole("heading", { level: 2 });
  expect(headings.slice(0, 2).map((heading) => heading.textContent)).toEqual(["Before departure", "After departure"]);
  expect(screen.getByText("Check your itinerary").tagName).toBe("STRONG");
  expect(screen.getByRole("link", { name: "Ask a question" })).toHaveAttribute("href", "/contact");
  fireEvent.change(screen.getByPlaceholderText("Search help articles or questions..."), { target: { value: "what is tourvaa" } });
  const article = screen.getByRole("button", { name: "What is Tourvaa?" });
  expect(article).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(article);
  expect(article).toHaveAttribute("aria-expanded", "true");
  fireEvent.change(screen.getByLabelText("Contents"), { target: { value: "help-section-1" } });
  expect(window.location.hash).toBe("#help-section-1");
  fireEvent.click(screen.getByRole("button", { name: /Help articles/ }));
  expect(window.location.hash).toBe("#help-articles");
  expect(screen.getByRole("button", { name: "Start Live Chat" })).toBeInTheDocument();
});

it("keeps the existing Help Centre header without published CMS content", () => {
  render(<HelpCentrePage />);
  expect(screen.getByRole("heading", { level: 1, name: "Tourvaa Customer Support Help Centre" })).toBeInTheDocument();
});

it("previews draft header and sections only from the same-origin CMS parent", () => {
  history.replaceState(null, "", "/help-centre?cms_preview=help-centre");
  const frame = document.createElement("iframe");
  document.body.append(frame);
  try {
    const parent = frame.contentWindow!;
    vi.spyOn(window, "parent", "get").mockReturnValue(parent);
    vi.spyOn(parent, "postMessage").mockImplementation(() => {});
    render(<HelpCentrePage />);
    const send = (source: Window) => fireEvent(window, new MessageEvent("message", {
      source,
      origin: location.origin,
      data: {
        type: "tourvaa:legal-draft:help-centre",
        header: { title: "Draft help", subtitle: "Draft subtitle" },
        data: [{ title: "Draft section", body: "Draft content" }],
      },
    }));

    send(window);
    expect(screen.queryByText("Draft help")).toBeNull();
    send(parent);
    expect(screen.getByRole("heading", { name: "Draft help", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Draft content")).toBeInTheDocument();
  } finally {
    vi.restoreAllMocks();
    frame.remove();
    history.replaceState(null, "", "/");
  }
});
