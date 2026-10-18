import { prisma } from "./prisma";
import { esc, shell } from "./email-templates";

/**
 * Campaign emails: the ones an admin writes, edits and sends, as opposed to the
 * receipts and welcomes the store sends on its own.
 *
 * The wording lives in the database so changing a sentence never needs a
 * deploy, and the defaults below are copied in the first time a template is
 * asked for. That is also what makes "reset to default" possible: there is
 * always something to go back to.
 */

/**
 * The four templates that ship with the store. Automation rules and audiences
 * point at these by name, so they can never be deleted or renamed.
 *
 * You can also write your own. Those get a generated key and live alongside
 * these, usable from Send manually but not attachable to an automation rule -
 * a rule has to know its template exists at build time.
 */
export type TemplateKey =
  | "abandoned_cart"
  | "payment_failed"
  | "cart_discount"
  | "delivery_resend";

/**
 * What an admin may write into a template body. Anything else in {{ }} is left
 * alone rather than blanked, so a typo shows up in the preview instead of
 * silently deleting a sentence.
 */
export const PLACEHOLDERS: { token: string; label: string }[] = [
  { token: "{{name}}", label: "Buyer's first name, or \"there\" if unknown" },
  { token: "{{product}}", label: "The product they were buying" },
  { token: "{{price}}", label: "The amount, e.g. ₹499" },
  { token: "{{link}}", label: "Link straight back to that product" },
  { token: "{{store}}", label: "Your store name" },
  { token: "{{discount}}", label: "Discount code, when you attach one" },
];

export type TemplateVars = {
  name: string;
  product: string;
  price: string;
  link: string;
  store: string;
  discount: string;
};

type Default = { name: string; subject: string; bodyHtml: string };

/**
 * Deliberately short and plain. These go to someone who has already decided
 * they want the thing, so the job is to remove the obstacle, not to sell again.
 */
export const TEMPLATE_DEFAULTS: Record<TemplateKey, Default> = {
  abandoned_cart: {
    name: "Abandoned checkout",
    subject: "You left {{product}} behind",
    bodyHtml:
      "<p>Hi {{name}},</p>" +
      "<p>You started buying <b>{{product}}</b> at {{store}} but didn't finish. " +
      "No problem, it happens.</p>" +
      "<p>If you still want it, everything is exactly where you left it:</p>" +
      "<p><a href=\"{{link}}\">Finish buying {{product}} ({{price}})</a></p>" +
      "<p>If you changed your mind, ignore this and I won't chase you again.</p>",
  },
  payment_failed: {
    name: "Payment failed",
    subject: "Your payment for {{product}} didn't go through",
    bodyHtml:
      "<p>Hi {{name}},</p>" +
      "<p>You tried to buy <b>{{product}}</b> at {{store}}, but your bank " +
      "declined the payment. Nothing was charged.</p>" +
      "<p>This is usually a card limit or an online-payments setting rather " +
      "than anything wrong with your card. Trying again, or using a different " +
      "card or UPI, normally works:</p>" +
      "<p><a href=\"{{link}}\">Try again ({{price}})</a></p>" +
      "<p>If it fails a second time, just reply to this email and I'll sort it out.</p>",
  },
  cart_discount: {
    name: "Second reminder with discount",
    subject: "Still thinking about {{product}}?",
    bodyHtml:
      "<p>Hi {{name}},</p>" +
      "<p>A while back you were about to buy <b>{{product}}</b>. It's still here.</p>" +
      "<p>Use the code <b>{{discount}}</b> at checkout to get a discount:</p>" +
      "<p><a href=\"{{link}}\">Buy {{product}}</a></p>" +
      "<p>This is the last time I'll email you about it.</p>",
  },
  delivery_resend: {
    name: "Resend delivery",
    subject: "Your {{product}} files",
    bodyHtml:
      "<p>Hi {{name}},</p>" +
      "<p>Here are your files for <b>{{product}}</b> again, in case the first " +
      "email went astray:</p>" +
      "<p><a href=\"{{link}}\">Download {{product}}</a></p>" +
      "<p>The link doesn't expire, so you can come back to it any time.</p>",
  },
};

export const TEMPLATE_KEYS = Object.keys(TEMPLATE_DEFAULTS) as TemplateKey[];

export function isTemplateKey(v: string): v is TemplateKey {
  // Own keys only: `in` would also call "constructor" a built-in.
  return Object.hasOwn(TEMPLATE_DEFAULTS, v);
}

export type CampaignTemplate = {
  key: string;
  name: string;
  subject: string;
  bodyHtml: string;
  /** One of the four above, as opposed to one you wrote. */
  isBuiltIn: boolean;
  /** True while a built-in still matches the shipped wording. */
  isDefault: boolean;
  updatedAt: Date | null;
};

function toTemplate(row: {
  key: string;
  name: string;
  subject: string;
  bodyHtml: string;
  updatedAt: Date;
}): CampaignTemplate {
  const def = TEMPLATE_DEFAULTS[row.key as TemplateKey];
  return {
    key: row.key,
    name: row.name,
    subject: row.subject,
    bodyHtml: row.bodyHtml,
    isBuiltIn: Boolean(def),
    isDefault:
      Boolean(def) &&
      row.subject === def.subject &&
      row.bodyHtml === def.bodyHtml,
    updatedAt: row.updatedAt,
  };
}

/**
 * Every template, seeding any that don't exist yet.
 *
 * Seeding on read rather than in a migration keeps the two in step: add a new
 * default in code and it appears, without a second database change.
 */
export async function loadTemplates(): Promise<CampaignTemplate[]> {
  const rows = await prisma.emailTemplate.findMany();
  const have = new Set(rows.map((r) => r.key));
  const missing = TEMPLATE_KEYS.filter((k) => !have.has(k));

  if (missing.length > 0) {
    await prisma.emailTemplate.createMany({
      data: missing.map((key) => ({ key, ...TEMPLATE_DEFAULTS[key] })),
      skipDuplicates: true,
    });
  }

  const all = missing.length > 0 ? await prisma.emailTemplate.findMany() : rows;

  // Built-ins first, in the order they are written in code, so the sidebar
  // never reshuffles when one is edited. Your own follow, newest last.
  const builtIns = TEMPLATE_KEYS.map((key) => {
    const row = all.find((r) => r.key === key);
    return row
      ? toTemplate(row)
      : {
          key,
          ...TEMPLATE_DEFAULTS[key],
          isBuiltIn: true,
          isDefault: true,
          updatedAt: null,
        };
  });
  const custom = all
    .filter((r) => !isTemplateKey(r.key))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(toTemplate);

  return [...builtIns, ...custom];
}

export async function loadTemplate(
  key: string
): Promise<CampaignTemplate | null> {
  const all = await loadTemplates();
  return all.find((t) => t.key === key) ?? null;
}

/**
 * Turn a name into a key that is safe in a URL and in the email ledger.
 *
 * The key is what identifies a send forever after, which is why it is derived
 * once at creation and never follows a later rename: renaming a template must
 * not orphan the record of everything it has already sent.
 */
function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return base || "template";
}

/** Create one of your own, starting from the abandoned-cart wording. */
export async function createTemplate(name: string): Promise<CampaignTemplate> {
  const clean = name.trim().slice(0, 80) || "Untitled template";
  const base = slugify(clean);

  // Built-in keys are reserved, and two of your own may share a name.
  const taken = new Set(
    (await prisma.emailTemplate.findMany({ select: { key: true } })).map(
      (r) => r.key
    )
  );
  for (const k of TEMPLATE_KEYS) taken.add(k);

  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}_${n}`;

  const row = await prisma.emailTemplate.create({
    data: {
      key,
      name: clean,
      // A blank page is harder to start from than something to edit.
      subject: TEMPLATE_DEFAULTS.abandoned_cart.subject,
      bodyHtml: TEMPLATE_DEFAULTS.abandoned_cart.bodyHtml,
    },
  });
  return toTemplate(row);
}

/**
 * Delete one of your own. Built-ins are refused: automation rules point at
 * them by name, and a rule whose template had vanished would fail silently.
 */
export async function deleteTemplate(key: string): Promise<boolean> {
  if (isTemplateKey(key)) return false;
  await prisma.emailTemplate.deleteMany({ where: { key } });
  return true;
}

/** Swap {{tokens}} for real values, escaping anything a buyer could influence. */
export function fillPlaceholders(text: string, vars: TemplateVars): string {
  return text.replace(/\{\{(\w+)\}\}/g, (whole, token: string) => {
    const value = (vars as Record<string, string | undefined>)[token];
    // Leave an unknown token visible rather than deleting the sentence around
    // it: a typo should be obvious in the preview, not silent in the inbox.
    return value === undefined ? whole : esc(value);
  });
}

/** Same, for a subject line, which is plain text and must not carry markup. */
function fillPlain(text: string, vars: TemplateVars): string {
  return text.replace(/\{\{(\w+)\}\}/g, (whole, token: string) => {
    const value = (vars as Record<string, string | undefined>)[token];
    return value === undefined ? whole : value;
  });
}

/** A rough plain-text twin of the HTML body, for clients that ask for one. */
function toPlainText(html: string): string {
  return html
    .replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, "$2: $1")
    .replace(/<\/p>|<br\s*\/?>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Last, so an escaped "&lt;" in the source comes out as "&lt;", not "<".
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Render a template into a real email, framed like every other store email. */
export function renderTemplate(
  template: { subject: string; bodyHtml: string },
  vars: TemplateVars,
  opts: { storeUrl: string; optOutUrl: string }
): { subject: string; html: string; text: string } {
  const subject = fillPlain(template.subject, vars);
  const body = fillPlaceholders(template.bodyHtml, vars);

  // Buyers never joined a mailing list, so the footer offers to stop these
  // emails specifically rather than claiming they subscribed to something.
  const footerHtml =
    `<p style="margin:0;font-size:12px;line-height:1.6;color:#9a9a9a">` +
    `You're getting this because you started a purchase at ${esc(vars.store)}.<br>` +
    `<a href="${esc(opts.optOutUrl)}" style="color:#9a9a9a;text-decoration:underline">Don't email me about purchases again</a></p>`;

  return {
    subject,
    html: shell({
      storeName: vars.store,
      storeUrl: opts.storeUrl,
      unsubscribeUrl: opts.optOutUrl,
      heading: subject,
      bodyHtml: `<tr><td style="font-size:15px;line-height:1.65;color:#333333">${body}</td></tr>`,
      footerHtml,
    }),
    text: `${toPlainText(body)}\n\nStop these emails: ${opts.optOutUrl}`,
  };
}
