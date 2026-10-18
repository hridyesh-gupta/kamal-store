"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Unlink,
} from "lucide-react";
import { pastedHtml } from "@/lib/pasted-html";

/**
 * The admin's formatting box for product copy.
 *
 * A `contentEditable` surface driven by `document.execCommand`. That API is
 * formally deprecated and still the only one every browser implements — the
 * alternative is a third-party editor an order of magnitude larger than this
 * whole component, for a field two people will ever type into.
 *
 * What it produces is only ever a *suggestion*: the value is re-sanitised on
 * the server before it is stored (see `sanitizeRichText`), so a broken or
 * hostile payload from here changes nothing about what the storefront renders.
 */

const FONT_SIZES = [
  { label: "Small", value: "0.875rem" },
  { label: "Normal", value: "" },
  { label: "Large", value: "1.25rem" },
  { label: "Huge", value: "1.75rem" },
];

// execCommand("fontSize") only speaks the legacy 1-7 scale and emits <font>.
// Size 7 is used as a marker that is then rewritten to a real CSS span.
const FONT_MARKER = "7";

type Tool = { icon: React.ReactNode; title: string; command: string; argument?: string };

const INLINE_TOOLS: Tool[] = [
  { icon: <Bold size={15} />, title: "Bold (Ctrl+B)", command: "bold" },
  { icon: <Italic size={15} />, title: "Italic (Ctrl+I)", command: "italic" },
  { icon: <Underline size={15} />, title: "Underline (Ctrl+U)", command: "underline" },
  { icon: <Strikethrough size={15} />, title: "Strikethrough", command: "strikeThrough" },
  { icon: <Link2 size={15} />, title: "Add link", command: "openLink" },
  { icon: <Unlink size={15} />, title: "Remove link", command: "unlink" },
];

const BLOCK_TOOLS: Tool[] = [
  { icon: <Pilcrow size={15} />, title: "Paragraph", command: "formatBlock", argument: "<p>" },
  { icon: <Heading2 size={15} />, title: "Heading", command: "formatBlock", argument: "<h2>" },
  { icon: <Heading3 size={15} />, title: "Subheading", command: "formatBlock", argument: "<h3>" },
  { icon: <Quote size={15} />, title: "Quote", command: "formatBlock", argument: "<blockquote>" },
  { icon: <List size={15} />, title: "Bulleted list", command: "insertUnorderedList" },
  { icon: <ListOrdered size={15} />, title: "Numbered list", command: "insertOrderedList" },
  { icon: <AlignLeft size={15} />, title: "Align left", command: "justifyLeft" },
  { icon: <AlignCenter size={15} />, title: "Align centre", command: "justifyCenter" },
  { icon: <AlignRight size={15} />, title: "Align right", command: "justifyRight" },
];

export function RichTextEditor({
  name,
  defaultValue = "",
  placeholder,
  minHeight = 220,
  /** Past this the box scrolls, so a long paste doesn't push the page away. */
  maxHeight = 480,
  /** Summary is one line of prose: no headings, lists or block quotes. */
  inlineOnly = false,
}: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  minHeight?: number;
  maxHeight?: number;
  inlineOnly?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(defaultValue);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  // The selection is lost the moment focus moves to the URL box, so it has to
  // be saved on the way in and restored on the way out.
  const savedRange = useRef<Range | null>(null);

  // Seed the editable surface once. React must not own this subtree afterwards
  // — re-rendering it from state would move the caret to the start on every
  // keystroke.
  useEffect(() => {
    if (editorRef.current && !editorRef.current.innerHTML) {
      editorRef.current.innerHTML = defaultValue;
    }
  }, [defaultValue]);

  function sync() {
    if (editorRef.current) setHtml(editorRef.current.innerHTML);
  }

  function run(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    sync();
  }

  function applyFontSize(size: string) {
    editorRef.current?.focus();
    if (!size) {
      // "Normal" removes any size span around the selection.
      document.execCommand("fontSize", false, "3");
    } else {
      document.execCommand("fontSize", false, FONT_MARKER);
    }
    const root = editorRef.current;
    if (root) {
      root.querySelectorAll(`font[size="${FONT_MARKER}"]`).forEach((el) => {
        const span = document.createElement("span");
        if (size) span.style.fontSize = size;
        span.innerHTML = el.innerHTML;
        el.replaceWith(span);
      });
      root.querySelectorAll('font[size="3"]').forEach((el) => {
        const frag = document.createRange().createContextualFragment(el.innerHTML);
        el.replaceWith(frag);
      });
    }
    sync();
  }

  function openLink() {
    const sel = window.getSelection();
    savedRange.current =
      sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
    const existing =
      sel?.anchorNode?.parentElement?.closest("a")?.getAttribute("href") ?? "";
    setLinkUrl(existing);
    setLinkOpen(true);
  }

  function applyLink() {
    const url = linkUrl.trim();
    setLinkOpen(false);
    if (!url) return;
    editorRef.current?.focus();
    if (savedRange.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(savedRange.current);
    }
    document.execCommand("createLink", false, url);
    sync();
  }

  const btn =
    "flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--admin-text)] transition-colors hover:bg-[var(--admin-hover)]";

  // Plain data, not closures: a toolbar built from functions that reach for
  // `editorRef.current` counts as touching a ref during render.
  const tools = inlineOnly ? INLINE_TOOLS : [...BLOCK_TOOLS, ...INLINE_TOOLS];

  function runTool(tool: Tool) {
    if (tool.command === "openLink") openLink();
    else run(tool.command, tool.argument);
  }

  return (
    <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)]">
      <input type="hidden" name={name} value={html} />

      <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--admin-border)] p-1.5">
        {tools.map((t) => (
          <button
            key={t.title}
            type="button"
            title={t.title}
            aria-label={t.title}
            // Pressing a toolbar button must not blur the editor, or the
            // selection it is meant to act on disappears first.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runTool(t)}
            className={btn}
          >
            {t.icon}
          </button>
        ))}

        <select
          aria-label="Font size"
          defaultValue=""
          onMouseDown={(e) => e.stopPropagation()}
          onChange={(e) => {
            applyFontSize(e.target.value);
            e.target.selectedIndex = 1; // back to "Normal"
          }}
          className="ml-1 cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-panel)] px-2 py-1 text-xs text-[var(--admin-text)]"
        >
          {FONT_SIZES.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          title="Clear formatting"
          aria-label="Clear formatting"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => run("removeFormat")}
          className={`${btn} ml-auto`}
        >
          <RemoveFormatting size={15} />
        </button>
      </div>

      {linkOpen && (
        <div className="flex items-center gap-2 border-b border-[var(--admin-border)] p-2">
          <input
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
              if (e.key === "Escape") setLinkOpen(false);
            }}
            placeholder="https://example.com"
            className="flex-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-panel)] px-2 py-1 text-sm text-[var(--admin-text)] outline-none"
          />
          <button
            type="button"
            onClick={applyLink}
            className="cursor-pointer rounded-lg bg-[#ff90e8] px-3 py-1 text-sm font-semibold text-black"
          >
            Link
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="cursor-pointer px-2 py-1 text-sm text-[var(--admin-muted)]"
          >
            Cancel
          </button>
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={!inlineOnly}
        data-placeholder={placeholder}
        onInput={sync}
        onBlur={sync}
        // Paste keeps the formatting (headings, lists, bold, links...) but not
        // the source's fonts, colours and sizes; see pastedHtml. Clipboard
        // contents with no HTML, or none worth keeping, go in as plain text.
        onPaste={(e) => {
          e.preventDefault();
          const html = pastedHtml(e.clipboardData.getData("text/html"), {
            inlineOnly,
            sizes: FONT_SIZES.map((f) => f.value).filter(Boolean),
          });
          if (html) document.execCommand("insertHTML", false, html);
          else document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
          sync();
        }}
        style={{ minHeight, maxHeight }}
        className="admin-rich-text w-full overflow-y-auto px-3 py-2 text-sm text-[var(--admin-text)] outline-none"
      />
    </div>
  );
}
