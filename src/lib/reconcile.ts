import { prisma } from "./prisma";
import { fetchRazorpayOrderPayments, isRazorpayConfigured } from "./razorpay";
import { fulfillOrder } from "./fulfillment";
import { settledBefore } from "./order-status";

/**
 * Ask Razorpay what really happened to orders our own database still calls
 * "created", and write the answer down.
 *
 * Why this exists: an order only becomes "paid" when the webhook fires or the
 * buyer's browser makes it back from the payment window. Miss both — a webhook
 * secret that isn't set, a dropped delivery, a closed tab at the wrong moment —
 * and a real, paid customer sits there with no files and no receipt, looking
 * exactly like someone who wandered off. Nothing else in the store ever
 * notices.
 *
 * It is also the safety rule for every recovery email we send: nobody is told
 * "you forgot to pay" until Razorpay has confirmed there was no payment.
 *
 * Safe to run as often as you like — `fulfillOrder` claims the row atomically,
 * so a double run can't double-deliver or double-email.
 */

export type ReconcileOutcome =
  /** Razorpay says captured. We delivered it: files, licence key and receipt. */
  | "rescued"
  /** Payment attempted and declined. Marked failed. */
  | "failed"
  /** Captured, then refunded. Marked refunded, not delivered. */
  | "refunded"
  /** No payment attempt at all. A genuine abandoned checkout; left untouched. */
  | "abandoned"
  /** Razorpay unreachable, or money is authorised but not yet captured. */
  | "unknown";

export type ReconcileEntry = {
  orderId: string;
  outcome: ReconcileOutcome;
  buyerEmail: string;
  productName: string;
  amount: number;
  currency: string;
};

export type ReconcileReport = {
  checked: number;
  rescued: number;
  failed: number;
  refunded: number;
  abandoned: number;
  unknown: number;
  entries: ReconcileEntry[];
  /** Set when we couldn't even start: no keys configured. */
  skippedReason?: "unconfigured";
};

const EMPTY: ReconcileReport = {
  checked: 0,
  rescued: 0,
  failed: 0,
  refunded: 0,
  abandoned: 0,
  unknown: 0,
  entries: [],
};

/**
 * How many orders one run will look at. Each one is a live API call to
 * Razorpay, and this runs inside a web request (a button click, or the
 * scheduled ping), so it has to finish in seconds rather than minutes.
 * A backlog just drains over the next few runs.
 */
const BATCH = 25;

function markAll(orderId: string, status: string) {
  // Order bumps are their own rows hanging off the parent and settle in the
  // same payment, so a verdict about the parent is a verdict about all of them.
  return prisma.order.updateMany({
    where: { OR: [{ id: orderId }, { parentOrderId: orderId }] },
    data: { status },
  });
}

/** Decide one order's fate from what Razorpay reports. */
async function reconcileOne(order: {
  id: string;
  providerOrderId: string;
}): Promise<ReconcileOutcome> {
  const payments = await fetchRazorpayOrderPayments(order.providerOrderId);

  // Null means the question failed, not that the answer is "no payment". Never
  // downgrade an order on a network blip — it retries on the next run.
  if (payments === null) return "unknown";

  if (payments.length === 0) return "abandoned";

  const captured = payments.find((p) => p.status === "captured");
  if (captured) {
    await fulfillOrder(order.id, captured.id);
    return "rescued";
  }

  const refunded = payments.find((p) => p.status === "refunded");
  if (refunded) {
    await markAll(order.id, "refunded");
    return "refunded";
  }

  // "authorized" means the money is held but not taken yet, and "created"
  // means the attempt is still open. Both are in flight: leave them be.
  const inFlight = payments.some(
    (p) => p.status === "authorized" || p.status === "created"
  );
  if (inFlight) return "unknown";

  await markAll(order.id, "failed");
  return "failed";
}

/**
 * Ask Razorpay about one order.
 *
 * The support case: a buyer says they paid and the order in front of you says
 * otherwise. Same verdicts as the batch run, so a payment Razorpay confirms is
 * delivered on the spot. Asking about an order bump asks about the payment
 * that carried it, since that is the only payment there is.
 */
export async function reconcileOrderById(
  orderId: string
): Promise<ReconcileOutcome | "not-applicable"> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      provider: true,
      providerOrderId: true,
      parentOrderId: true,
    },
  });
  if (!order || order.provider !== "razorpay") return "not-applicable";

  const target = order.parentOrderId
    ? await prisma.order.findUnique({
        where: { id: order.parentOrderId },
        select: { id: true, providerOrderId: true },
      })
    : order;
  if (!target?.providerOrderId) return "not-applicable";
  return reconcileOne(target);
}

/**
 * Reconcile the unpaid Razorpay orders that are old enough to judge.
 *
 * `parentOrderId: null` keeps this to parent orders only: fulfilling a parent
 * cascades to its bumps, whereas settling a bump on its own would leave the
 * real sale unpaid.
 */
export async function reconcileStuckOrders(
  opts: {
    limit?: number;
    /**
     * Check only these orders. Used before a manual send: whoever is about to
     * be told "you forgot to pay" gets checked against Razorpay first, which is
     * the rule the whole feature rests on.
     */
    orderIds?: string[];
  } = {}
): Promise<ReconcileReport> {
  const { limit = BATCH, orderIds } = opts;
  if (!isRazorpayConfigured()) {
    return { ...EMPTY, skippedReason: "unconfigured" };
  }
  if (orderIds && orderIds.length === 0) return { ...EMPTY, entries: [] };

  const stuck = await prisma.order.findMany({
    where: {
      status: "created",
      provider: "razorpay",
      parentOrderId: null,
      providerOrderId: { not: "" },
      createdAt: { lt: settledBefore() },
      ...(orderIds ? { id: { in: orderIds } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: orderIds ? orderIds.length : limit,
    include: {
      buyer: { select: { email: true } },
      product: { select: { name: true } },
    },
  });

  const report: ReconcileReport = { ...EMPTY, entries: [] };

  for (const order of stuck) {
    let outcome: ReconcileOutcome;
    try {
      outcome = await reconcileOne(order);
    } catch (e) {
      // One bad order must not abort the batch: the next one might be the
      // paying customer waiting for their files.
      console.error("reconcile failed for order", order.id, e);
      outcome = "unknown";
    }

    report.checked += 1;
    report[outcome] += 1;
    report.entries.push({
      orderId: order.id,
      outcome,
      buyerEmail: order.buyer.email,
      productName: order.product.name,
      amount: order.amount,
      currency: order.currency,
    });
  }

  return report;
}

/**
 * Turn a report into plain sentences for the admin.
 *
 * Deliberately not one comma-spliced line: "checked 3 unpaid orders, 1 was
 * paid, 2 never paid" reads like a contradiction. The headline says what we
 * looked at and *why* it looked unpaid (our records, not the truth), then each
 * outcome gets its own sentence saying what we found and what we did about it.
 */
export function summariseReconcile(r: ReconcileReport): {
  headline: string;
  lines: string[];
} {
  if (r.skippedReason === "unconfigured") {
    return {
      headline: "Razorpay is not set up, so there was nothing to check.",
      lines: [],
    };
  }
  if (r.checked === 0) {
    return {
      headline: "Nothing to check. Every order is already settled.",
      lines: [],
    };
  }

  const orders = (n: number) => `${n} ${n === 1 ? "order" : "orders"}`;
  const headline = `Your store had ${orders(r.checked)} with no payment recorded. We asked Razorpay about each one:`;

  const lines: string[] = [];
  if (r.rescued) {
    lines.push(
      `${orders(r.rescued)} had in fact been paid for. The money was always in your Razorpay account, but the customer never got their files because the payment never reached your store. Sent just now: files, licence key and receipt.`
    );
  }
  if (r.refunded) {
    lines.push(
      `${orders(r.refunded)} were paid and then refunded. Marked as refunded. Nothing to send.`
    );
  }
  if (r.failed) {
    lines.push(
      `${orders(r.failed)} had a payment that was declined by the bank. Marked as failed. These people wanted to buy and could not.`
    );
  }
  if (r.abandoned) {
    lines.push(
      `${orders(r.abandoned)} were never paid for at all. The customer left before entering their card. These are your abandoned carts.`
    );
  }
  if (r.unknown) {
    lines.push(
      `${orders(r.unknown)} could not be checked right now, either because Razorpay did not answer or the payment is still going through. Left untouched and checked again next time.`
    );
  }

  return { headline, lines };
}

/**
 * Rebuild a report from the query string the "Check with Razorpay" button
 * redirects with. Every field is re-validated: these numbers arrive from the
 * URL bar, where anyone can type anything.
 */
export function reportFromParams(params: {
  checked?: string;
  rescued?: string;
  failed?: string;
  refunded?: string;
  abandoned?: string;
  unknown?: string;
  skipped?: string;
}): ReconcileReport {
  const n = (v: string | undefined) => {
    const parsed = Number(v);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  };
  return {
    checked: n(params.checked),
    rescued: n(params.rescued),
    failed: n(params.failed),
    refunded: n(params.refunded),
    abandoned: n(params.abandoned),
    unknown: n(params.unknown),
    entries: [],
    ...(params.skipped === "unconfigured"
      ? { skippedReason: "unconfigured" as const }
      : {}),
  };
}
