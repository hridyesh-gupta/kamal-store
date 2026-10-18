import { sanitizeRichText } from "./rich-text";

/**
 * Turns what the clipboard holds into markup the rich-text editor keeps.
 *
 * Letting the browser paste on its own brings the source's inline styles
 * along: its font, its text colour (white text copied from a dark page vanishes
 * on the admin's white box), and a pixel font-size on every run, which would
 * then pin the storefront's text to whatever size the source happened to use.
 * So the clipboard's HTML is read for what it means — headings, paragraphs,
 * lists, quotes, bold, italics, underline, strikethrough, links, alignment —
 * and rebuilt from those alone, which is the set the toolbar itself can make.
 *
 * Google Docs marks bold and italics with styled spans rather than tags, and
 * wraps a whole paste in `<b style="font-weight:normal">`, so an element's
 * styles are read as marks as well as its tag. Word and web pages mostly use
 * real tags.
 *
 * Browser-only: it parses with DOMParser, whose document runs no scripts and
 * loads no images. The result still goes through sanitizeRichText, here and
 * again on the server when the form is saved.
 */

type Options = {
  /** One-line fields: marks and links only, block breaks become <br>. */
  inlineOnly: boolean;
  /** Font sizes the editor's own size menu sets. Any other size is dropped. */
  sizes: string[];
};

type Ctx = Options & { inLink: boolean };

/** Dropped along with everything inside them. */
const SKIP = new Set([
  "script", "style", "meta", "link", "title", "head", "template", "noscript",
  "iframe", "object", "embed", "svg", "math", "canvas", "video", "audio",
  "img", "picture", "source", "input", "button", "select", "textarea", "option",
]);

/** Elements that start a new line. Containers among them are see-through. */
const BLOCKS = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote",
  "pre", "hr", "div", "section", "article", "main", "header", "footer", "aside",
  "nav", "figure", "figcaption", "address", "center", "details", "summary",
  "dl", "dt", "dd", "table", "thead", "tbody", "tfoot", "tr", "caption",
  "form", "fieldset", "body", "html",
]);

const BLOCK_SELECTOR = [...BLOCKS].join(",");

/** Blocks whose contents are a single run of text. */
const TEXT_BLOCKS = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "dt", "dd", "caption",
  "figcaption", "summary", "address",
]);

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}

function styleOf(el: Element, prop: string): string {
  return (el as HTMLElement).style?.getPropertyValue(prop).trim().toLowerCase() ?? "";
}

/** Runs of whitespace are one space in HTML, outside <pre>. */
function collapse(text: string): string {
  return text.replace(/\s+/g, " ");
}

/**
 * Where a block ended inside a run of text. Two blocks side by side leave two
 * of these, which should read as one line break rather than a blank line.
 * U+2029 can't come from the pasted text itself: collapse() turns it to a space.
 */
const BLOCK_BREAK = "\u2029";

/** Strips the spaces and line breaks a block's content starts or ends with. */
function tidy(html: string): string {
  return html
    .replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, "")
    .replace(/\u2029\s*/g, "<br>")
    .replace(/(?:<br>\s*){3,}/g, "<br><br>")
    .replace(/ {2,}/g, " ");
}

function hasContent(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").trim().length > 0;
}

function alignOf(el: Element): string {
  const align = styleOf(el, "text-align") || (el.getAttribute("align") ?? "").toLowerCase();
  return align === "center" || align === "right" || align === "justify"
    ? ` style="text-align:${align}"`
    : "";
}

/** The inline marks an element applies, from its tag and from its styles. */
function marksOf(el: Element, ctx: Ctx): string[] {
  const tag = el.tagName.toLowerCase();
  const marks: string[] = [];

  const weight = styleOf(el, "font-weight");
  const numeric = Number(weight);
  const heavy = weight === "bold" || weight === "bolder" || numeric >= 600;
  const light = weight === "normal" || weight === "lighter" || (numeric > 0 && numeric < 600);
  if (heavy || ((tag === "b" || tag === "strong") && !light)) marks.push("strong");

  const fontStyle = styleOf(el, "font-style");
  if (
    fontStyle === "italic" ||
    fontStyle === "oblique" ||
    (["i", "em", "cite", "dfn"].includes(tag) && fontStyle !== "normal")
  ) {
    marks.push("em");
  }

  const decoration = `${styleOf(el, "text-decoration")} ${styleOf(el, "text-decoration-line")}`;
  // A link is underlined already; Docs styles its link text underlined too.
  if (!ctx.inLink && (tag === "u" || tag === "ins" || decoration.includes("underline"))) {
    marks.push("u");
  }
  if (["s", "strike", "del"].includes(tag) || decoration.includes("line-through")) {
    marks.push("s");
  }

  const vertical = styleOf(el, "vertical-align");
  if (tag === "sup" || vertical === "super") marks.push("sup");
  if (tag === "sub" || vertical === "sub") marks.push("sub");
  if (tag === "mark") marks.push("mark");
  if (["code", "kbd", "samp", "tt"].includes(tag)) marks.push("code");
  return marks;
}

function inlineNode(node: Node, ctx: Ctx): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(collapse(node.textContent ?? ""));
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  return inlineElement(node as Element, ctx);
}

function inlineChildren(parent: Node, ctx: Ctx): string {
  return Array.from(parent.childNodes)
    .map((child) => inlineNode(child, ctx))
    .join("");
}

/** An element inside a run of text. A block here becomes a line break. */
function inlineElement(el: Element, ctx: Ctx): string {
  const tag = el.tagName.toLowerCase();
  if (SKIP.has(tag)) return "";
  if (tag === "br") return "<br>";
  if (tag === "hr") return BLOCK_BREAK;

  if (BLOCKS.has(tag)) {
    const inner = inlineChildren(el, ctx);
    return hasContent(inner) ? `${BLOCK_BREAK}${inner}${BLOCK_BREAK}` : "";
  }

  const href = tag === "a" ? (el.getAttribute("href") ?? "").trim() : "";
  const linking = Boolean(href) && !ctx.inLink;
  let html = inlineChildren(el, { ...ctx, inLink: ctx.inLink || linking });
  if (!html) return "";

  for (const mark of marksOf(el, ctx).reverse()) html = `<${mark}>${html}</${mark}>`;

  const size = styleOf(el, "font-size");
  if (ctx.sizes.includes(size)) html = `<span style="font-size:${size}">${html}</span>`;

  if (linking) html = `<a href="${escapeAttr(href)}">${html}</a>`;
  // Table cells in a row read as words in a sentence.
  if (tag === "td" || tag === "th") html = `${html} `;
  return html;
}

/** One list item: its own text, then any list nested inside it. */
function listItem(li: Element, ctx: Ctx): string {
  let text = "";
  let nested = "";
  for (const child of Array.from(li.childNodes)) {
    const tag = child.nodeType === Node.ELEMENT_NODE ? (child as Element).tagName.toLowerCase() : "";
    if (tag === "ul" || tag === "ol") nested += block(child as Element, ctx);
    else text += inlineNode(child, ctx);
  }
  const content = tidy(text);
  if (!hasContent(content) && !nested) return "";
  return `<li${alignOf(li)}>${content}${nested}</li>`;
}

function block(el: Element, ctx: Ctx): string {
  const tag = el.tagName.toLowerCase();

  if (tag === "hr") return "<hr>";

  if (tag === "pre") {
    const text = (el.textContent ?? "").replace(/\r\n?/g, "\n");
    return text.trim() ? `<pre>${escapeText(text)}</pre>` : "";
  }

  if (tag === "ul" || tag === "ol") {
    const items = Array.from(el.childNodes)
      .map((child) => {
        if (child.nodeType !== Node.ELEMENT_NODE) {
          const text = tidy(inlineNode(child, ctx));
          return hasContent(text) ? `<li>${text}</li>` : "";
        }
        const childEl = child as Element;
        const childTag = childEl.tagName.toLowerCase();
        if (childTag === "li") return listItem(childEl, ctx);
        // A list nested straight inside a list, as Docs sometimes writes it.
        if (childTag === "ul" || childTag === "ol") {
          const nested = block(childEl, ctx);
          return nested ? `<li>${nested}</li>` : "";
        }
        const text = tidy(inlineElement(childEl, ctx));
        return hasContent(text) ? `<li>${text}</li>` : "";
      })
      .join("");
    return items ? `<${tag}>${items}</${tag}>` : "";
  }

  if (tag === "blockquote") {
    const inner = blocks(el, ctx);
    return inner ? `<blockquote>${inner}</blockquote>` : "";
  }

  if (tag === "tr") {
    const row = tidy(inlineChildren(el, ctx));
    return hasContent(row) ? `<p>${row}</p>` : "";
  }

  if (TEXT_BLOCKS.has(tag)) {
    const content = tidy(inlineChildren(el, ctx));
    if (!hasContent(content)) return "";
    // The storefront styles h1 to h4; the two smallest fold into h4.
    const out = /^h[1-6]$/.test(tag) ? (tag === "h5" || tag === "h6" ? "h4" : tag) : "p";
    return `<${out}${alignOf(el)}>${content}</${out}>`;
  }

  // A container (div, section, a table, or an inline element such as Docs'
  // <b> wrapper that holds whole paragraphs): only its contents matter.
  return blocks(el, ctx);
}

/** Children as blocks. Loose text between blocks is gathered into a <p>. */
function blocks(parent: Node, ctx: Ctx): string {
  let out = "";
  let run = "";
  const flush = () => {
    const content = tidy(run);
    if (hasContent(content)) out += `<p>${content}</p>`;
    run = "";
  };

  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      run += escapeText(collapse(child.textContent ?? ""));
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as Element;
    const tag = el.tagName.toLowerCase();
    if (SKIP.has(tag)) continue;
    if (BLOCKS.has(tag) || el.querySelector(BLOCK_SELECTOR)) {
      flush();
      out += block(el, ctx);
    } else {
      run += inlineElement(el, ctx);
    }
  }
  flush();
  return out;
}

/**
 * Clean editor markup for a clipboard's `text/html`, or "" when nothing in it
 * survives (an image on its own, say), so the caller can fall back to the
 * plain text.
 */
export function pastedHtml(clipboardHtml: string, options: Options): string {
  const doc = new DOMParser().parseFromString(clipboardHtml, "text/html");
  const ctx: Ctx = { ...options, inLink: false };
  const html = options.inlineOnly ? tidy(inlineChildren(doc.body, ctx)) : blocks(doc.body, ctx);
  return hasContent(html) ? sanitizeRichText(html) : "";
}
