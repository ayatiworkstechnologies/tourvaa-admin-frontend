"use client";

import { useEffect, useId, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type ChainedCommands } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { LuBold, LuItalic, LuUnderline, LuHeading2, LuHeading3, LuPilcrow, LuList, LuListOrdered, LuLink, LuUnlink, LuUndo2, LuRedo2, LuEraser } from "react-icons/lu";
import { createLegalEditorContent, LEGAL_BODY_STYLES, legalLink, readLegalBody, readLegalEditor, writeLegalBody } from "@/lib/cms/legalBody";

const EXTENSIONS = [TableKit, StarterKit.configure({
  heading: { levels: [2, 3] },
  blockquote: false,
  code: false,
  codeBlock: false,
  horizontalRule: false,
  strike: false,
  trailingNode: false,
  link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (url) => Boolean(legalLink(url)) },
})];

const TABLE_ACTIONS = [
  { label: "Add row", run: (chain: ChainedCommands) => chain.addRowAfter() },
  { label: "Add column", run: (chain: ChainedCommands) => chain.addColumnAfter() },
  { label: "Delete row", run: (chain: ChainedCommands) => chain.deleteRow() },
  { label: "Delete column", run: (chain: ChainedCommands) => chain.deleteColumn() },
  { label: "Delete table", run: (chain: ChainedCommands) => chain.deleteTable() },
];

const TOOLS = [
  { Icon: LuBold, label: "Bold (Ctrl or Command+B)", active: "bold", run: (chain: ChainedCommands) => chain.toggleBold() },
  { Icon: LuItalic, label: "Italic (Ctrl or Command+I)", active: "italic", run: (chain: ChainedCommands) => chain.toggleItalic() },
  { Icon: LuUnderline, label: "Underline (Ctrl or Command+U)", active: "underline", run: (chain: ChainedCommands) => chain.toggleUnderline() },
  { Icon: LuHeading2, label: "Heading 2", active: "heading", attrs: { level: 2 }, run: (chain: ChainedCommands) => chain.setHeading({ level: 2 }) },
  { Icon: LuHeading3, label: "Heading 3", active: "heading", attrs: { level: 3 }, run: (chain: ChainedCommands) => chain.setHeading({ level: 3 }) },
  { Icon: LuPilcrow, label: "Paragraph", active: "paragraph", run: (chain: ChainedCommands) => chain.setParagraph() },
  { Icon: LuList, label: "Bullet list", active: "bulletList", run: (chain: ChainedCommands) => chain.toggleBulletList() },
  { Icon: LuListOrdered, label: "Numbered list", active: "orderedList", run: (chain: ChainedCommands) => chain.toggleOrderedList() },
  { Icon: LuUndo2, label: "Undo", run: (chain: ChainedCommands) => chain.undo() },
  { Icon: LuRedo2, label: "Redo", run: (chain: ChainedCommands) => chain.redo() },
  { Icon: LuEraser, label: "Clear formatting", run: (chain: ChainedCommands) => chain.unsetAllMarks().clearNodes() },
];

const BUTTON = "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-slate-700 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-600 aria-pressed:bg-sky-100 aria-pressed:text-sky-900";

export default function LegalRichTextEditor({
  value, onChange, placeholder = "Write the clause body…", readOnly = false, invalid = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  invalid?: boolean;
}) {
  const displayed = useRef<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const linkId = useId();
  const editor = useEditor({
    extensions: EXTENSIONS,
    immediatelyRender: false,
    editable: !readOnly,
    editorProps: {
      attributes: { class: `${LEGAL_BODY_STYLES} min-h-40 whitespace-pre-wrap px-3 py-2 text-sm outline-none`,
        role: "textbox", "aria-label": "Body", "aria-multiline": "true",
        "aria-invalid": String(invalid), "aria-readonly": String(readOnly), "aria-placeholder": placeholder },
    },
    onUpdate: ({ editor }) => {
      const body = new DOMParser().parseFromString(editor.getHTML(), "text/html").body;
      // Tiptap considers a table with blank cells empty, even after row edits.
      const next = editor.isEmpty && !body.querySelector("table") ? "" : writeLegalBody(readLegalEditor(body));
      if (displayed.current !== next) {
        displayed.current = next;
        onChange(next);
      }
    },
  });

  useEffect(() => {
    if (!editor || displayed.current === value) return;
    const container = document.createElement("div");
    container.append(createLegalEditorContent(readLegalBody(value)));
    editor.chain().setMeta("addToHistory", false)
      .setContent(container.innerHTML, { emitUpdate: false, parseOptions: { preserveWhitespace: "full" } })
      .run();
    displayed.current = value;
  }, [editor, value]);

  useEffect(() => { editor?.setEditable(!readOnly, false); }, [editor, readOnly]);

  const toolbar = useEditorState({
    editor,
    selector: ({ editor }) => ({
      active: TOOLS.map((tool) => tool.active ? editor?.isActive(tool.active, tool.attrs) ?? false : undefined),
      empty: editor?.isEmpty ?? true,
      inTable: editor?.isActive("table"),
      selected: editor && !editor.state.selection.empty,
    }),
  });

  function uppercaseSelection() {
    if (!editor || readOnly) return;
    const { doc, selection: { from, to }, tr } = editor.state;
    // Map each original run through the transaction so links, marks and
    // paragraph boundaries survive even when uppercase changes text length.
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText || !node.text) return;
      const start = Math.max(from, pos);
      const end = Math.min(to, pos + node.nodeSize);
      const text = node.text.slice(start - pos, end - pos);
      if (text && text !== text.toUpperCase()) {
        tr.replaceWith(tr.mapping.map(start), tr.mapping.map(end), doc.type.schema.text(text.toUpperCase(), node.marks));
      }
    });
    if (tr.docChanged) editor.view.dispatch(tr);
    editor.commands.focus();
  }

  function applyLink() {
    const href = legalLink(link);
    if (!href) {
      setLinkError(true);
      return;
    }
    if (!editor || readOnly) return;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      chain.setLink({ href }).run();
    }
    setLink(null);
  }

  return (
    <div className="min-w-0 rounded-xl border border-dash-border bg-white focus-within:border-sky-600">
      {!readOnly && <div role="group" aria-label="Body formatting" className="flex flex-wrap gap-0.5 border-b border-dash-border p-1.5">
        {TOOLS.map(({ Icon, label, run }, index) => (
          <button key={label} type="button" aria-label={label} aria-pressed={toolbar?.active[index]} title={label} className={BUTTON}
            disabled={!editor} onMouseDown={(event) => event.preventDefault()} onClick={() => { if (editor) run(editor.chain().focus()).run(); }}>
            <Icon size={16} aria-hidden />
          </button>
        ))}
        <button type="button" title="Uppercase selected text" aria-label="Uppercase selected text"
          disabled={!toolbar?.selected} className={BUTTON + " text-xs font-bold disabled:opacity-40"}
          onMouseDown={(event) => event.preventDefault()} onClick={uppercaseSelection}>AA</button>
        {(toolbar?.inTable ? TABLE_ACTIONS : [{
          label: "Insert table", run: (chain: ChainedCommands) => chain.insertTable({ rows: 3, cols: 2, withHeaderRow: true }),
        }]).map(({ label, run }) => (
          <button key={label} type="button" disabled={!editor}
            className="rounded-md px-2 text-xs font-semibold text-slate-700 hover:bg-sky-50"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => { if (editor) run(editor.chain().focus()).run(); }}>{label}</button>
        ))}
        <button type="button" aria-label="Insert or edit link" title="Insert or edit link" className={BUTTON}
          disabled={!editor} onMouseDown={(event) => event.preventDefault()} onClick={() => { setLink(editor?.getAttributes("link").href ?? ""); setLinkError(false); }}>
          <LuLink size={16} aria-hidden />
        </button>
        <button type="button" aria-label="Remove link" title="Remove link" className={BUTTON}
          disabled={!editor} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().extendMarkRange("link").unsetLink().run()}>
          <LuUnlink size={16} aria-hidden />
        </button>
      </div>}
      {!readOnly && link !== null && (
        <div className="flex flex-wrap items-center gap-2 border-b border-dash-border p-2 text-sm">
          <label htmlFor={linkId}>Link URL</label>
          <input id={linkId} value={link} onChange={(event) => { setLink(event.target.value); setLinkError(false); }}
            autoFocus aria-invalid={linkError} className="min-w-0 flex-1 rounded border border-dash-border p-1.5"
            onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); applyLink(); }
              if (event.key === "Escape") { setLink(null); editor?.commands.focus(); }
            }} />
          <button type="button" onClick={applyLink} className="rounded bg-sky-700 px-2 py-1 text-white">Apply link</button>
          <button type="button" onClick={() => { setLink(null); editor?.commands.focus(); }} className="px-2 py-1">Cancel</button>
          {linkError && <p className="w-full text-red-700" role="alert">Enter an HTTP, HTTPS, email, or internal link.</p>}
        </div>
      )}
      <div className="relative">
        {!readOnly && toolbar?.empty && <span aria-hidden className="pointer-events-none absolute inset-x-3 top-2 text-sm text-slate-500">{placeholder}</span>}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
