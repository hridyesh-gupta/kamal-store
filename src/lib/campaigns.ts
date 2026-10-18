import { prisma } from "./prisma";
import { formatMoney } from "./money";
import { getSettings } from "./settings";
import { reconcileStuckOrders } from "./reconcile";
import { settledBefore } from "./order-status";
import {
  loadTemplate,
  renderTemplate,
  type TemplateVars,
} from "./campaign-templates";
import {
  buyerOptOutUrl,
  mailConfigured,
  remainingToday,
  sendBatch,
  storeUrl,
} from "./mail";
import type { Currency } from "./constants";
import {
  audienceMeta,
  type Audience,
  type CampaignRecipient,
  type SkipReason,
} from "./campaign-audience";

// Re-exported so callers have one place to import from.
export {
  AUDIENCES,
  SKIP_LABELS,
  audienceMeta,
  isAudience,
} from "./campaign-audience";
export type { Audience, CampaignRecipient, SkipReason } from "./campaign-audience";

/**
 * Sending an email to people picked off a list of orders.
 *
 * Everything here exists to stop one specific disaster: telling somebody they
 * forgot to pay when they in fact paid and are sitting there undelivered. So no
 * campaign reaches an unpaid audience until those exact orders have been
 * re-checked against Razorpay, and every other guard below is applied at send
 * time rather than when the list was drawn - a list on screen goes stale the
 * moment somebody pays.
 */

/**
 * Who is on this list, and who among them can actually be emailed.
 *
 * The skip reasons are worked out here so the screen can grey those rows out
 * and say why, rather than letting somebody tick 12 people and be told after
 * the fact that only 9 were sent.
 */
export async function listRecipients(
  audience: Audience,
  templateKey: string,
  window: {
    /** Ignore anything younger than this. The rule's "wait" setting. */
    minAgeMinutes?: number;
    /** Ignore anything older than this. The "stop chasing" setting. */
    maxAgeMinutes?: number;
  } = {}
): Promise<CampaignRecipient[]> {
  const { status } = audienceMeta(audience);
  const unpaid = audience !== "paid";

  const now = Date.now();
  const ago = (m: number) => new Date(now - m * 60 * 1000);
  // An order minutes old is still in progress, not a lost sale. The settling
  // window is the floor even when a rule asks for something shorter.
  const newest =
    window.minAgeMinutes !== undefined
      ? new Date(Math.min(ago(window.minAgeMinutes).getTime(), settledBefore().getTime()))
      : settledBefore();

  const orders = await prisma.order.findMany({
    where: {
      status,
      parentOrderId: null,
      ...(unpaid
        ? {
            createdAt: {
              lt: newest,
              ...(window.maxAgeMinutes !== undefined
                ? { gt: ago(window.maxAgeMinutes) }
                : {}),
            },
          }
        : {}),
    },
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    take: 500,
    select: {
      id: true,
      amount: true,
      currency: true,
      createdAt: true,
      buyerId: true,
      buyer: { select: { email: true, name: true, emailOptOut: true } },
      product: { select: { id: true, name: true, slug: true } },
    },
  });
  if (orders.length === 0) return [];

  // One query each for the two "has something changed since?" checks, rather
  // than one per row.
  const [alreadySent, laterPurchases] = await Promise.all([
    prisma.emailEvent.findMany({
      where: { kind: templateKey, orderId: { in: orders.map((o) => o.id) } },
      select: { orderId: true },
    }),
    unpaid
      ? prisma.order.findMany({
          where: {
            status: "paid",
            buyerId: { in: orders.map((o) => o.buyerId) },
            productId: { in: orders.map((o) => o.product.id) },
          },
          select: { buyerId: true, productId: true },
        })
      : Promise.resolve([]),
  ]);

  const sentFor = new Set(alreadySent.map((e) => e.orderId));
  const bought = new Set(
    laterPurchases.map((o) => `${o.buyerId}:${o.productId}`)
  );

  return orders.map((o) => {
    let skip: SkipReason | null = null;
    if (!o.buyer.email) skip = "no-email";
    else if (o.buyer.emailOptOut) skip = "opted-out";
    else if (sentFor.has(o.id)) skip = "already-sent";
    else if (bought.has(`${o.buyerId}:${o.product.id}`)) skip = "bought-since";

    return {
      orderId: o.id,
      email: o.buyer.email,
      name: o.buyer.name,
      productName: o.product.name,
      productSlug: o.product.slug,
      amount: o.amount,
      currency: o.currency,
      createdAt: o.createdAt,
      skip,
    };
  });
}

export type SendOutcome = {
  sent: number;
  /** Rows dropped at send time, and why. */
  skipped: Partial<Record<SkipReason | "no-quota" | "settled", number>>;
  /** True when nothing was really sent because the store is in dry run. */
  dryRun: boolean;
  error?: "unconfigured" | "send-failed";
};

/**
 * Send one campaign to a chosen set of orders.
 *
 * `subject` and `bodyHtml` are whatever the admin had on screen, which may be
 * an edit of the saved template - the point of the compose step is that the
 * wording can change per send without saving over the template.
 */
export async function sendCampaign(opts: {
  audience: Audience;
  templateKey: string;
  orderIds: string[];
  subject: string;
  bodyHtml: string;
  discountCode?: string;
  /**
   * Decide and record, but send nothing. Preview rows are written under a
   * `preview_` kind so they never collide with the real (orderId, kind) dedupe
   * - a rehearsal must not block the real send that follows it.
   */
  dryRun?: boolean;
}): Promise<SendOutcome> {
  const { audience, templateKey, orderIds, subject, bodyHtml, dryRun } = opts;
  const skipped: SendOutcome["skipped"] = {};

  if (!mailConfigured()) {
    return { sent: 0, skipped, dryRun: false, error: "unconfigured" };
  }
  if (orderIds.length === 0) return { sent: 0, skipped, dryRun: false };

  const settings = await getSettings();

  // The rule the whole feature rests on: before anyone unpaid is told they
  // didn't pay, ask Razorpay about these exact orders. Anything that had in
  // fact been paid is delivered by this call and drops out of the list below.
  if (audience !== "paid") {
    await reconcileStuckOrders({ orderIds });
  }

  // Re-read after reconciling: statuses may have just changed under us.
  const fresh = await listRecipients(audience, templateKey);
  const wanted = new Set(orderIds);
  const chosen = fresh.filter((r) => wanted.has(r.orderId));

  // Orders that reconciliation moved out of this audience entirely.
  const vanished = orderIds.length - chosen.length;
  if (vanished > 0) skipped.settled = vanished;

  let eligible = chosen.filter((r) => {
    if (r.skip) {
      skipped[r.skip] = (skipped[r.skip] ?? 0) + 1;
      return false;
    }
    return true;
  });

  const budget = await remainingToday();
  if (eligible.length > budget) {
    skipped["no-quota"] = eligible.length - budget;
    eligible = eligible.slice(0, budget);
  }
  if (eligible.length === 0) {
    return { sent: 0, skipped, dryRun: Boolean(dryRun) };
  }

  // Fall back to the saved wording if the caller sent nothing. A template that
  // has been deleted since the screen was drawn stops the send rather than
  // going out with an empty body.
  const saved = await loadTemplate(templateKey);
  const finalSubject = subject.trim() || saved?.subject;
  const finalBody = bodyHtml.trim() || saved?.bodyHtml;
  if (!finalSubject || !finalBody) {
    return { sent: 0, skipped, dryRun: false, error: "unconfigured" };
  }

  const tokens = await buyerTokens(eligible.map((r) => r.email));
  const base = storeUrl();

  const emails = eligible.map((r) => {
    const vars: TemplateVars = {
      name: r.name.trim().split(" ")[0] || "there",
      product: r.productName,
      price: formatMoney(r.amount, r.currency as Currency),
      link: `${base}/l/${r.productSlug}`,
      store: settings.storeName,
      discount: opts.discountCode ?? "",
    };
    const rendered = renderTemplate(
      { subject: finalSubject, bodyHtml: finalBody },
      vars,
      { storeUrl: base, optOutUrl: buyerOptOutUrl(tokens[r.email] ?? "") }
    );
    return {
      to: r.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      meta: { kind: templateKey, orderId: r.orderId },
    };
  });

  if (dryRun) {
    await prisma.emailEvent.createMany({
      data: emails.map((e) => ({
        email: e.to,
        orderId: e.meta.orderId,
        kind: previewKind(templateKey),
        status: "preview",
      })),
      skipDuplicates: true,
    });
    return { sent: emails.length, skipped, dryRun: true };
  }

  try {
    await sendBatch(settings.storeName, emails);
  } catch (e) {
    console.error("campaign send failed", e);
    return { sent: 0, skipped, dryRun: false, error: "send-failed" };
  }

  return { sent: emails.length, skipped, dryRun: false };
}

/** Opt-out tokens for a set of buyers, keyed by email. */
async function buyerTokens(emails: string[]): Promise<Record<string, string>> {
  const buyers = await prisma.buyer.findMany({
    where: { email: { in: emails } },
    select: { email: true, optOutToken: true },
  });
  return Object.fromEntries(buyers.map((b) => [b.email, b.optOutToken]));
}

/**
 * Who is due a second reminder: they got the first one, it was long enough ago,
 * and they still have not paid. Never the whole list - that is the difference
 * between a follow-up and spam.
 */
export async function listSecondReminderOrders(
  hoursSinceFirst: number
): Promise<string[]> {
  const cutoff = new Date(Date.now() - hoursSinceFirst * 60 * 60 * 1000);

  const firsts = await prisma.emailEvent.findMany({
    where: {
      kind: "abandoned_cart",
      status: "sent",
      sentAt: { lt: cutoff },
      orderId: { not: null },
    },
    select: { orderId: true },
  });
  const ids = firsts
    .map((e) => e.orderId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) return [];

  // Still unpaid, and not already chased a second time.
  const [stillUnpaid, seconds] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: ids }, status: "created" },
      select: { id: true },
    }),
    prisma.emailEvent.findMany({
      where: { kind: "cart_discount", orderId: { in: ids } },
      select: { orderId: true },
    }),
  ]);
  const done = new Set(seconds.map((e) => e.orderId));
  return stillUnpaid.map((o) => o.id).filter((id) => !done.has(id));
}

/**
 * The ledger kind a dry run writes under.
 *
 * Kept separate from the real kind so a preview cannot trip the unique
 * (orderId, kind) rule and silently block the email it was rehearsing.
 */
export function previewKind(templateKey: string): string {
  return `preview_${templateKey}`;
}

export type PreviewRow = {
  email: string;
  kind: string;
  orderId: string | null;
  sentAt: Date;
};

/** What dry run has decided to send but held back, newest first. */
export async function listPreviews(limit = 25): Promise<PreviewRow[]> {
  const rows = await prisma.emailEvent.findMany({
    where: { status: "preview" },
    orderBy: { sentAt: "desc" },
    take: limit,
    select: { email: true, kind: true, orderId: true, sentAt: true },
  });
  return rows.map((r) => ({
    ...r,
    kind: r.kind.replace(/^preview_/, ""),
  }));
}

/** Clear the rehearsal log, for when you have read it and want a clean slate. */
export async function clearPreviews(): Promise<number> {
  const { count } = await prisma.emailEvent.deleteMany({
    where: { status: "preview" },
  });
  return count;
}

/** The campaign kinds that count as chasing a sale, as opposed to delivering one. */
export const RECOVERY_KINDS = [
  "abandoned_cart",
  "payment_failed",
  "cart_discount",
];

export type Recovered = { count: number; inr: number; usd: number };

/**
 * Orders that were chased and then paid.
 *
 * Exact rather than inferred: an order is only counted if a recovery email for
 * it is in the ledger and it is now paid. We only ever email unpaid orders, so
 * "emailed, and now paid" can only have happened in that order.
 *
 * This is the number that says whether any of the recovery work was worth
 * doing. Without it, the feature can only ever be believed rather than judged.
 */
export async function recoveredSince(since?: Date): Promise<Recovered> {
  const chased = await prisma.emailEvent.findMany({
    where: {
      kind: { in: RECOVERY_KINDS },
      status: "sent",
      orderId: { not: null },
      ...(since ? { sentAt: { gte: since } } : {}),
    },
    select: { orderId: true },
  });
  const ids = [...new Set(chased.map((e) => e.orderId))].filter(
    (id): id is string => Boolean(id)
  );
  if (ids.length === 0) return { count: 0, inr: 0, usd: 0 };

  const paid = await prisma.order.findMany({
    where: { id: { in: ids }, status: "paid" },
    select: { amount: true, currency: true },
  });
  const sum = (c: string) =>
    paid.filter((o) => o.currency === c).reduce((a, o) => a + o.amount, 0);
  return { count: paid.length, inr: sum("INR"), usd: sum("USD") };
}
