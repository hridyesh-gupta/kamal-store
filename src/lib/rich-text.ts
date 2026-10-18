/**
 * Sanitising and flattening for the admin's rich-text fields.
 *
 * The product summary and description are authored as HTML in the admin
 * editor, which means they are stored as HTML and rendered with
 * `dangerouslySetInnerHTML`. Only one person can write them, but "only the
 * admin can do it" stops being a guarantee the moment that account is
 * borrowed, and stored XSS on a storefront runs against every visitor. So
 * nothing goes to the database until it has been through `sanitizeRichText`,
 * on the server, whatever the editor claims to have produced.
 *
 * The approach is an allowlist: unknown tags are unwrapped (their text is
 * kept), unknown attributes are dropped, and a short list of tags is deleted
 * along with everything inside them. Anything not explicitly permitted below
 * cannot survive, which is the opposite of trying to enumerate what's unsafe.
 */

/** Tags kept, with their contents. */
const ALLOWED_TAGS = new Set([
  "p", "br", "hr", "div", "span",
  "strong", "b", "em", "i", "u", "s", "strike", "mark", "sub", "sup",
  "a", "ul", "ol", "li",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "blockquote", "code", "pre",
]);

/** Tags that never close, so they are emitted self-contained. */
const VOID_TAGS = new Set(["br", "hr"]);

/**
 * Tags deleted along with their contents. Unwrapping these would keep the
 * payload as visible text (`<script>` body, CSS rules), which is worse than
 * dropping it.
 */
const DROP_SUBTREE = new Set([
  "script", "style", "iframe", "object", "embed", "noscript",
  "template", "svg", "math", "form", "input", "button", "textarea", "select",
]);

/** CSS declarations the editor is allowed to set. Everything else is dropped. */
const ALLOWED_STYLE_PROPS = new Set([
  "font-size", "font-weight", "font-style",
  "text-align", "text-decoration", "text-decoration-line",
]);

/** Guards `font-size: <anything>` from becoming an injection vector. */
const SAFE_STYLE_VALUE = /^[a-z0-9 .,%#()/-]+$/i;

const MAX_LENGTH = 100_000;

/** Only these schemes may appear in an href. */
function safeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  // Strip whitespace and control characters first: a tab inside
  // "java<TAB>script:" is still javascript: to a browser, but not to a naive check.
  const flattened = Array.from(value)
    .filter((ch) => ch.charCodeAt(0) > 32)
    .join("")
    .toLowerCase();
  if (
    flattened.startsWith("javascript:") ||
    flattened.startsWith("data:") ||
    flattened.startsWith("vbscript:")
  ) {
    return null;
  }
  if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i.test(value)) return value;
  // Bare domains typed into the link box ("example.com/x") get a scheme.
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(value)) return `https://${value}`;
  return null;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Keeps only the allowlisted declarations from a style attribute. */
function cleanStyle(raw: string): string {
  const kept: string[] = [];
  for (const decl of raw.split(";")) {
    const idx = decl.indexOf(":");
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (!value || value.length > 60 || !SAFE_STYLE_VALUE.test(value)) continue;
    if (/expression|url\s*\(|@import/i.test(value)) continue;
    kept.push(`${prop}:${value}`);
  }
  return kept.join(";");
}

type Attr = { name: string; value: string };

/** Pulls `name="value"` / `name='value'` / `name=value` / `name` out of a tag. */
function parseAttrs(source: string): Attr[] {
  const attrs: Attr[] = [];
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const value = m[3] ?? m[4] ?? m[5] ?? "";
    attrs.push({ name: m[1].toLowerCase(), value });
  }
  return attrs;
}

/** Rebuilds an opening tag with only the attributes that tag is allowed. */
function renderOpenTag(tag: string, attrs: Attr[]): string {
  const out: string[] = [];

  if (tag === "a") {
    const href = attrs.find((a) => a.name === "href");
    const url = href ? safeHref(href.value) : null;
    // A link with nothing safe to point at is still worth keeping as text, so
    // the anchor is emitted without an href rather than dropped.
    if (url) {
      out.push(`href="${escapeAttr(url)}"`);
      const external = /^https?:/i.test(url);
      if (external) out.push('target="_blank"', 'rel="noopener noreferrer nofollow"');
    }
  }

  const style = attrs.find((a) => a.name === "style");
  if (style) {
    const cleaned = cleanStyle(style.value);
    if (cleaned) out.push(`style="${escapeAttr(cleaned)}"`);
  }

  return out.length ? `<${tag} ${out.join(" ")}>` : `<${tag}>`;
}

/**
 * Returns HTML containing only allowlisted tags and attributes.
 *
 * Unknown tags are unwrapped rather than deleted so that pasting from a word
 * processor keeps its words even when it loses its markup; only the tags in
 * DROP_SUBTREE take their contents with them.
 */
export function sanitizeRichText(input: string): string {
  if (!input) return "";
  const html = input.slice(0, MAX_LENGTH);

  let out = "";
  const openStack: string[] = [];
  let i = 0;
  // >0 while inside a dropped subtree; counts nesting of the same tag.
  let skipDepth = 0;
  let skipTag = "";

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      if (!skipDepth) out += html.slice(i);
      break;
    }
    if (!skipDepth) out += html.slice(i, lt);

    // Comments and doctypes carry nothing we want.
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<!", lt)) {
      const end = html.indexOf(">", lt);
      i = end < 0 ? html.length : end + 1;
      continue;
    }

    const gt = html.indexOf(">", lt);
    if (gt < 0) {
      // An unterminated "<" is text, not a tag.
      if (!skipDepth) out += html.slice(lt).replace(/</g, "&lt;");
      break;
    }

    const raw = html.slice(lt + 1, gt);
    const closing = raw.startsWith("/");
    const body = closing ? raw.slice(1) : raw;
    const nameMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(body.trim());
    i = gt + 1;

    if (!nameMatch) continue;
    const tag = nameMatch[1].toLowerCase();

    if (skipDepth > 0) {
      if (tag === skipTag) skipDepth += closing ? -1 : 1;
      if (skipDepth === 0) skipTag = "";
      continue;
    }

    if (DROP_SUBTREE.has(tag)) {
      // Self-closing forms of these have nothing to skip to.
      if (!closing && !/\/\s*$/.test(body)) {
        skipDepth = 1;
        skipTag = tag;
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) continue; // unwrap: keep the text, lose the tag

    if (VOID_TAGS.has(tag)) {
      if (!closing) out += `<${tag}>`;
      continue;
    }

    if (closing) {
      const at = openStack.lastIndexOf(tag);
      if (at < 0) continue; // stray close tag
      // Close anything left open inside it, innermost first.
      for (let d = openStack.length - 1; d >= at; d--) out += `</${openStack[d]}>`;
      openStack.length = at;
      continue;
    }

    const attrs = parseAttrs(body.slice(tag.length));
    out += renderOpenTag(tag, attrs);
    if (!/\/\s*$/.test(body)) openStack.push(tag);
  }

  while (openStack.length) out += `</${openStack.pop()}>`;
  return out.trim();
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", "#160": " ",
};

/**
 * Flattens rich text to a single line of plain text.
 *
 * Needed wherever the value lands somewhere that cannot render HTML — the
 * `<meta name="description">` tag, an email body, a product card's one-line
 * blurb — because a raw `<p>` in any of those is visible to the reader.
 */
export function plainText(input: string, maxLength?: number): string {
  if (!input) return "";
  const text = input
    // Block boundaries are the only thing that should survive as a space.
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6]|\/blockquote)\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#?[a-z0-9]+);/gi, (m, code: string) => ENTITIES[code.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
  if (maxLength && text.length > maxLength) {
    return `${text.slice(0, maxLength - 1).trimEnd()}…`;
  }
  return text;
}

/** True when the value has no visible content (an empty editor still posts markup). */
export function isBlankRichText(input: string): boolean {
  return plainText(input).length === 0 && !/<(img|hr)\b/i.test(input);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Prepares a stored value for `dangerouslySetInnerHTML`.
 *
 * Everything written before the rich-text editor existed is plain text with
 * real newlines, which used to render under `whitespace-pre-line`. Handed
 * straight to innerHTML those newlines collapse and a carefully broken-up
 * description becomes one run-on paragraph. So a value with no tags in it is
 * treated as what it is — text — and its line breaks are preserved. Nothing
 * has to be migrated; the first save through the editor replaces it with real
 * markup.
 */
export function toRenderableHtml(value: string): string {
  if (!value) return "";
  // Sanitised again on the way out, not only on the way in: rows written
  // before the editor existed were stored as plain text and never went through
  // `sanitizeRichText`, and this is the point at which they stop being text and
  // start being markup.
  if (/<[a-z][^>]*>/i.test(value)) return sanitizeRichText(value);
  return escapeHtml(value).replace(/\r?\n/g, "<br>");
}
