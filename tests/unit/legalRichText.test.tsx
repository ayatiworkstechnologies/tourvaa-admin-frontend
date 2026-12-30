import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { describe, expect, it, vi } from "vitest";
import LegalRichTextEditor from "@/components/admin/cms/LegalRichTextEditor";
import LegalPageEditor from "@/components/admin/cms/LegalPageEditor";
import LegalBody from "@/components/public/LegalBody";
import { legalLink, readLegalBody, readLegalEditor, writeLegalBody } from "@/lib/cms/legalBody";
import { CONTENT_BLOCK_TABS, ContentBlockPanel } from "@/app/admin/cms/cmsShared";
import { LEGAL_PAGES } from "@/lib/cms/legalPages";

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), put: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/api/client", () => ({ default: api }));
vi.mock("@/hooks/useToast", () => ({ useToast: () => toast }));

function insertBody(element: HTMLElement, html: string) {
  const { editor } = element as HTMLElement & { editor: Editor };
  act(() => { editor.commands.insertContent(html); });
}

describe("Legal rich text", () => {
  it.each([...Object.values(LEGAL_PAGES).map(({ block }) => block), "cookie_page"])(
    "%s saves editorial metadata in its own header block",
    async (block) => {
      api.get.mockResolvedValue({ data: { data: { data: { title: "Published policy" }, version: 3 } } });
      api.put.mockClear().mockResolvedValue({ data: { data: { version: 4 } } });
      const tab = CONTENT_BLOCK_TABS.find((item) => item.blockKey === `${block}_hero`)!;
      render(<ContentBlockPanel tab={tab} />);
      fireEvent.change(await screen.findByLabelText("Last Updated"), { target: { value: "2026-12-17" } });
      fireEvent.change(screen.getByLabelText("Banner heading"), { target: { value: "Ask us" } });
      fireEvent.change(screen.getByLabelText("Contact button path or HTTPS link"), { target: { value: "/contact" } });
      fireEvent.change(screen.getByLabelText("Policy Version"), { target: { value: "2.5" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(api.put).toHaveBeenCalledWith(`/cms/content-blocks/${block}_hero`, {
        expected_version: 3,
        data: expect.objectContaining({ title: "Published policy", last_updated: "2026-12-17", policy_version: "2.5", support_title: "Ask us", support_link: "/contact" }),
      }));
    },
  );

  it("opens legacy paragraphs as literal text without writing a draft", async () => {
    const onChange = vi.fn();
    const legacy = "First paragraph\n\nTerms < conditions & fees";
    render(<LegalRichTextEditor value={legacy} onChange={onChange} />);
    const editor = await screen.findByRole("textbox", { name: "Body" });
    expect(Array.from(editor.querySelectorAll("p"), (p) => p.textContent)).toEqual(["First paragraph", "Terms < conditions & fees"]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("round trips supported formatting between the editor and the public renderer", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<LegalRichTextEditor value="" onChange={onChange} />);
    const editor = await screen.findByRole("textbox", { name: "Body" });
    const html = "<h2>Scope</h2><h3>Details</h3><p><b>Bold</b><i>Italic</i><u>Underline</u><br><a href='/contact'>Contact</a></p><ul><li>Bullet</li></ul><ol><li>Numbered</li></ol>";
    insertBody(editor, html);
    const saved: string = onChange.mock.lastCall?.[0];
    rerender(<LegalBody value={saved} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Scope");
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Details");
    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    expect(screen.getByText("Italic").tagName).toBe("EM");
    expect(screen.getByText("Underline").tagName).toBe("U");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/contact");
    expect(screen.getAllByRole("list").map((list) => list.tagName)).toEqual(["UL", "OL"]);
    rerender(<LegalRichTextEditor value={saved} onChange={onChange} />);
    expect(within(await screen.findByRole("textbox", { name: "Body" })).getByRole("link")).toHaveAttribute("href", "/contact");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("inserts and edits a policy table and preserves its headers when saved", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<LegalRichTextEditor value="" onChange={onChange} />);
    const box = await screen.findByRole("textbox", { name: "Body" });
    fireEvent.click(screen.getByRole("button", { name: "Insert table" }));
    expect(within(box).getAllByRole("columnheader")).toHaveLength(2);
    fireEvent.click(await screen.findByRole("button", { name: "Add row" }));
    fireEvent.click(screen.getByRole("button", { name: "Add column" }));
    const saved = onChange.mock.lastCall?.[0];
    rerender(<LegalBody value={saved} />);
    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    rerender(<LegalRichTextEditor value={saved} onChange={onChange} />);
    expect(within(await screen.findByRole("textbox", { name: "Body" })).getAllByRole("row")).toHaveLength(4);
  });

  it("uppercases the selection and keeps its links and bold formatting", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<LegalRichTextEditor value="" onChange={onChange} />);
    const box = await screen.findByRole("textbox", { name: "Body" }) as HTMLElement & { editor: Editor };
    insertBody(box, "<p><b>see</b> <a href='/terms'>terms</a></p>");
    act(() => { box.editor.commands.selectAll(); });
    fireEvent.click(screen.getByRole("button", { name: "Uppercase selected text" }));
    rerender(<LegalBody value={onChange.mock.lastCall?.[0]} />);
    expect(screen.getByText("SEE").tagName).toBe("STRONG");
    expect(screen.getByRole("link", { name: "TERMS" })).toHaveAttribute("href", "/terms");
  });

  it("limits rendered tags and attributes and drops unsupported URLs", () => {
    const body = 'tourvaa-rich-text-v1:[{"tag":"script","children":["ignored"]},{"tag":"p","onclick":"ignored","children":[{"tag":"a","href":"data:text/plain,example","children":["Link text"]}]}]';
    const { container } = render(<LegalBody value={body} />);
    expect(container.querySelector("script,a,[onclick]")).toBeNull();
    expect(screen.getByText("Link text")).toBeInTheDocument();
    expect(legalLink("//example.com")).toBeUndefined();
    expect(legalLink("https://example.com/path")).toBe("https://example.com/path");
    expect(legalLink("mailto:help@example.com")).toBe("mailto:help@example.com");
  });

  it("stores text and allowlisted formatting instead of DOM attributes", () => {
    const root = new DOMParser().parseFromString("<p id='draft'><strong>Approved text</strong></p><style>ignored</style>", "text/html").body;
    const saved = writeLegalBody(readLegalEditor(root));
    expect(saved).not.toContain("draft");
    expect(saved).not.toContain("ignored");
    expect(readLegalBody(saved)).toEqual([{ tag: "p", children: [{ tag: "strong", children: ["Approved text"] }] }]);
  });

  it.each(Object.entries(LEGAL_PAGES))("%s adds, previews, saves, reopens and removes a clause independently", async (_, page) => {
    api.get.mockClear();
    api.put.mockClear();
    const tab = CONTENT_BLOCK_TABS.find((item) => item.blockKey === `${page.block}_sections`)!;
    expect(tab.key).toBe(`${page.tab}-sections`);
    const legacy = "Existing text\nSecond paragraph\n";
    let block = { data: { items: [{ title: "Existing clause", body: legacy }] }, version: 4 };
    api.get.mockImplementation(async () => ({ data: { data: block } }));
    api.put.mockImplementation(async (_, request) => {
      block = { data: request.data, version: block.version + 1 };
      return { data: { data: block } };
    });
    const preview = vi.fn();
    const panel = render(<ContentBlockPanel tab={tab} onRecordsPreview={preview} />);
    expect(await screen.findByText("Existing text")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+ Add" }));
    fireEvent.change(screen.getAllByRole("textbox", { name: "" })[1], { target: { value: "New clause" } });
    const editor = (await screen.findAllByRole("textbox", { name: "Body" }))[1];
    insertBody(editor, "<h3>New body</h3>");
    expect(api.put).not.toHaveBeenCalled();
    expect(preview.mock.lastCall?.[0][1].body).toContain('"h3"');
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith(`/cms/content-blocks/${page.block}_sections`, expect.objectContaining({ expected_version: 4 })));
    expect(block.data.items[0].body).toBe(legacy);
    expect(block.data.items[1].title).toBe("New clause");
    panel.unmount();
    render(<ContentBlockPanel tab={tab} />);
    expect(await screen.findByRole("heading", { name: "New body" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(block.data.items).toEqual([{ title: "Existing clause", body: legacy }]));
  });

  it("uses the shared rich-text editor for Cookie Policy", () => {
    const tab = CONTENT_BLOCK_TABS.find((item) => item.blockKey === "cookie_page_sections");
    expect(tab?.fields[0].subfields?.find((field) => field.key === "body")?.type).toBe("rich-text");
  });

  it("keeps a long unsaved clause when switching sections and preview modes", async () => {
    const longBody = "Published policy text. ".repeat(500).trim();
    api.put.mockClear();
    api.get.mockImplementation(async (path: string) => ({ data: { data: {
      data: path.endsWith("_sections") ? { items: [{ title: "Clause", body: longBody }] } : {},
      version: 1,
    } } }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    try {
      render(<LegalPageEditor page="supplier-privacy" />);
      fireEvent.click(screen.getByRole("button", { name: /Clauses \/ Sections/ }));
      const editor = await screen.findByRole("textbox", { name: "Body" });
      expect(editor.textContent).toBe(longBody);
      insertBody(editor, "<strong>Draft revision</strong> ");
      fireEvent.click(screen.getByRole("button", { name: /Page Header/ }));
      fireEvent.click(screen.getByRole("button", { name: "Preview only" }));
      fireEvent.click(screen.getByRole("button", { name: "Split" }));
      fireEvent.click(screen.getByRole("button", { name: /Clauses \/ Sections/ }));
      expect(screen.getByRole("textbox", { name: "Body" })).toBe(editor);
      expect(editor.querySelector("strong")).toHaveTextContent("Draft revision");
      expect(api.put).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("supports a read-only value without exposing formatting actions", async () => {
    render(<LegalRichTextEditor value="Published clause" onChange={vi.fn()} readOnly invalid />);
    const editor = await screen.findByRole("textbox", { name: "Body" });
    expect(editor).toHaveAttribute("contenteditable", "false");
    expect(editor).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("group", { name: "Body formatting" })).toBeNull();
  });
});
