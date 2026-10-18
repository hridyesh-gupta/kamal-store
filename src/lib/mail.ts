import { prisma } from "./prisma";
import type { TemplateKey } from "./campaign-templates";

// Resend integration. Sending is intentionally throttled: the store never sends
// more than DAILY_CAP emails per UTC day, staying safely under Resend's free
// 100/day hard limit.
//
// Every send goes through sendEmail/sendBatch, and both write the EmailEvent
// ledger themselves. That's deliberate: the cap is only trustworthy if it's
// impossible to send without being counted, so a new kind of email added later
// shows up in the quota without anyone remembering to log it.

export const DAILY_CAP = 95;

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const RESEND_BATCH_ENDPOINT = "https://api.resend.com/emails/batch";

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** What this send is, and who/what it relates to — written to the ledger. */
  meta: EmailMeta;
};

/**
 * `launch` rows carry both a subscriber and a product: that pair is unique, and
 * is what stops anyone being emailed twice about the same product.
 *
 * Campaign kinds (abandoned_cart and friends) carry an orderId instead. That
 * pair is unique too, and it is the only thing that stops a buyer being chased
 * twice about the same checkout - the launch rule keys on subscriberId, which
 * is always null for a buyer, so it never protected them.
 */
/**
 * The known kinds, plus any template key you invent. The open end is why this
 * is not a closed union: a template you create at runtime cannot be in a type
 * written at build time, and its sends still have to be logged and counted.
 */
export type EmailKind =
  | "welcome"
  | "receipt"
  | "launch"
  // The owner's weekly digest. Counted like any other send, because it costs
  // the same quota as one.
  | "weekly_summary"
  | TemplateKey
  | (string & {});
export type EmailMeta = {
  kind: EmailKind;
  subscriberId?: string | null;
  productId?: string | null;
  orderId?: string | null;
};

/** Record sends against the daily cap. Never throws — the mail is already gone. */
async function logSends(
  entries: { email: OutgoingEmail; resendId: string }[]
): Promise<void> {
  if (entries.length === 0) return;
  try {
    await prisma.emailEvent.createMany({
      data: entries.map(({ email, resendId }) => ({
        email: email.to,
        subscriberId: email.meta.subscriberId ?? null,
        productId: email.meta.productId ?? null,
        orderId: email.meta.orderId ?? null,
        kind: email.meta.kind,
        resendId,
      })),
      skipDuplicates: true,
    });
  } catch (e) {
    console.error("email ledger write failed", e);
  }
}

/** True when the Resend API key and sender address are configured. */
export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM_ADDR);
}

/** Public base URL used in email links (unsubscribe, product pages). */
export function storeUrl(): string {
  return (process.env.STORE_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
}

function fromLine(storeName: string): string {
  return `${storeName} <${process.env.MAIL_FROM_ADDR}>`;
}

function replyTo(): string | undefined {
  return process.env.MAIL_REPLY_TO || undefined;
}

/** Start of the current UTC day — the boundary the daily cap resets on. */
export function utcDayStart(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

/** How many emails have been sent so far today, all kinds included. */
export function sentToday(): Promise<number> {
  // status "preview" is a dry run that decided to send and then didn't. It must
  // never count against the budget, or a rehearsal would block a real launch.
  return prisma.emailEvent.count({
    where: { sentAt: { gte: utcDayStart() }, status: "sent" },
  });
}

/** How many of each kind went out, keyed by kind. */
export type KindCounts = Record<string, number>;

/** Sends split by kind since `from` (default: today), so a total can show where it went. */
export async function sentByKind(from = utcDayStart()): Promise<KindCounts> {
  const rows = await prisma.emailEvent.groupBy({
    by: ["kind"],
    where: { sentAt: { gte: from }, status: "sent" },
    _count: { _all: true },
  });
  const counts: KindCounts = {};
  for (const r of rows) counts[r.kind] = r._count._all;
  return counts;
}

/** Today's sends split by kind, so the quota shows where it went. */
export function sentTodayByKind(): Promise<KindCounts> {
  return sentByKind();
}

/** The same over a recent window, for "how much do I actually send" figures. */
export function sentLastDaysByKind(days = 30): Promise<KindCounts> {
  return sentByKind(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

/** Emails still allowed to go out today. */
export async function remainingToday(): Promise<number> {
  return Math.max(0, DAILY_CAP - (await sentToday()));
}

/** Send a single email. Returns the Resend message id. Throws on failure. */
export async function sendEmail(
  storeName: string,
  email: OutgoingEmail
): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY not set");
  const res = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromLine(storeName),
      to: [email.to],
      reply_to: replyTo(),
      subject: email.subject,
      html: email.html,
      text: email.text,
      headers: email.headers,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend ${res.status}: ${await res.text().catch(() => "")}`);
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string };
  const resendId = data.id ?? "";
  await logSends([{ email, resendId }]);
  return resendId;
}

/**
 * Send up to 100 emails in one Resend request (avoids the free-tier per-second
 * rate limit that a loop would hit). Returns message ids aligned to the input
 * order. Throws if the whole batch request fails.
 */
export async function sendBatch(
  storeName: string,
  emails: OutgoingEmail[]
): Promise<string[]> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY not set");
  if (emails.length === 0) return [];

  const res = await fetch(RESEND_BATCH_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      emails.map((e) => ({
        from: fromLine(storeName),
        to: [e.to],
        reply_to: replyTo(),
        subject: e.subject,
        html: e.html,
        text: e.text,
        headers: e.headers,
      }))
    ),
  });
  if (!res.ok) {
    throw new Error(`Resend ${res.status}: ${await res.text().catch(() => "")}`);
  }
  const body = (await res.json().catch(() => ({}))) as {
    data?: { id?: string }[];
  };
  const ids = emails.map((_, i) => body.data?.[i]?.id ?? "");
  await logSends(emails.map((email, i) => ({ email, resendId: ids[i] })));
  return ids;
}

/** Human-facing unsubscribe URL (a page with a confirmation). */
export function unsubscribeUrl(token: string): string {
  return `${storeUrl()}/unsubscribe/${token}`;
}

/**
 * Where a buyer goes to stop purchase emails. Separate from the mailing-list
 * unsubscribe: a buyer may want their receipts and no marketing, or the other
 * way round, and one link cannot mean both.
 */
export function buyerOptOutUrl(token: string): string {
  return `${storeUrl()}/unsubscribe/buyer/${token}`;
}

/** POST endpoint for RFC 8058 one-click unsubscribe (used in headers only). */
export function unsubscribePostUrl(token: string): string {
  return `${storeUrl()}/api/unsubscribe/${token}`;
}

/** Standard unsubscribe headers so inbox providers show a native unsub button. */
export function unsubscribeHeaders(token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribePostUrl(token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
