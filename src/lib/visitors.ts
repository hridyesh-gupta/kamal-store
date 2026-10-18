import { prisma } from "./prisma";

/**
 * What can be known about people who never told you who they are.
 *
 * The honest limit first: an anonymous visitor has no email, no name and no
 * phone number, because they have not given you one. Nothing here can invent
 * those. The moment somebody types an email at checkout they stop being
 * anonymous and appear under Sales instead - including when they abandon.
 *
 * So this measures behaviour rather than identity: how many browsers came, what
 * they looked at, where they arrived from, and how far down the funnel they
 * got. That is enough to answer the questions that actually matter - which
 * product gets looked at and ignored, and which traffic source is worth more of
 * your time.
 *
 * Visits are recorded by a beacon that runs in the browser (see VisitBeacon),
 * so anything without JavaScript - most crawlers and bots - never appears.
 * That makes these numbers smaller than a server log and much closer to real
 * people.
 */

export type VisitorRange = 7 | 30 | 90;

export type FunnelStep = {
  label: string;
  /** Unique visitors (or orders) that reached this step. */
  count: number;
  /** Percentage of the step above, or null for the first step. */
  ofPrevious: number | null;
  help: string;
};

export type NamedCount = { name: string; count: number; sub?: string };

export type VisitorInsights = {
  days: VisitorRange;
  visitors: number;
  views: number;
  viewsPerVisitor: number;
  returning: number;
  funnel: FunnelStep[];
  topProducts: NamedCount[];
  referrers: NamedCount[];
  countries: NamedCount[];
  devices: NamedCount[];
  /** Nothing has been recorded at all, which usually means no traffic yet. */
  empty: boolean;
};

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;
}

/**
 * Where a visit came from, as something readable.
 *
 * Full URLs are useless in a list - a hundred rows for a hundred Reddit
 * threads. The hostname is the answer to "which channel is working".
 */
function referrerLabel(raw: string, ownHost: string): string {
  if (!raw) return "Direct or unknown";
  try {
    const host = new URL(raw).hostname.replace(/^www\./, "");
    if (host === ownHost) return "Your own store";
    return host;
  } catch {
    return "Direct or unknown";
  }
}

/** Rough device split. Only phone-vs-computer, which is all the string supports. */
function deviceLabel(userAgent: string): string {
  if (!userAgent) return "Unknown";
  return /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent)
    ? "Phone or tablet"
    : "Computer";
}

function topN(counts: Map<string, number>, n: number): NamedCount[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
}

export async function getVisitorInsights(
  days: VisitorRange = 30,
  ownHost = ""
): Promise<VisitorInsights> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [visits, products, orders] = await Promise.all([
    prisma.visit.findMany({
      where: { createdAt: { gte: since } },
      select: {
        visitorId: true,
        path: true,
        productId: true,
        referrer: true,
        country: true,
        userAgent: true,
      },
      // A hard ceiling so one viral day cannot exhaust memory. Well above what
      // a store this size produces; if it is ever hit the figures become "at
      // least this many", which is still useful.
      take: 50_000,
    }),
    prisma.product.findMany({ select: { id: true, name: true } }),
    prisma.order.findMany({
      where: { createdAt: { gte: since }, parentOrderId: null },
      select: { status: true },
    }),
  ]);

  if (visits.length === 0) {
    return {
      days,
      visitors: 0,
      views: 0,
      viewsPerVisitor: 0,
      returning: 0,
      funnel: [],
      topProducts: [],
      referrers: [],
      countries: [],
      devices: [],
      empty: true,
    };
  }

  const productName = new Map(products.map((p) => [p.id, p.name]));

  const perVisitor = new Map<string, number>();
  const productViews = new Map<string, number>();
  const referrers = new Map<string, number>();
  const countries = new Map<string, number>();
  const devices = new Map<string, number>();

  // Funnel membership is counted per visitor, not per view: one person
  // refreshing checkout five times is one person who reached checkout.
  const sawProduct = new Set<string>();
  const sawCheckout = new Set<string>();

  const bump = (m: Map<string, number>, key: string) =>
    m.set(key, (m.get(key) ?? 0) + 1);

  for (const v of visits) {
    perVisitor.set(v.visitorId, (perVisitor.get(v.visitorId) ?? 0) + 1);
    bump(referrers, referrerLabel(v.referrer, ownHost));
    bump(countries, v.country || "Unknown");
    bump(devices, deviceLabel(v.userAgent));

    if (v.path.startsWith("/checkout/")) sawCheckout.add(v.visitorId);
    else if (v.productId) sawProduct.add(v.visitorId);

    if (v.productId) {
      bump(productViews, productName.get(v.productId) ?? "Deleted product");
    }
  }

  const visitors = perVisitor.size;
  const views = visits.length;
  const returning = [...perVisitor.values()].filter((n) => n > 1).length;

  // Anyone who reached checkout necessarily saw a product first, even if the
  // product view landed outside this window.
  const productViewers = new Set([...sawProduct, ...sawCheckout]).size;
  const checkoutReached = sawCheckout.size;
  const ordersStarted = orders.length;
  const ordersPaid = orders.filter((o) => o.status === "paid").length;

  const funnel: FunnelStep[] = [
    {
      label: "Visited the store",
      count: visitors,
      ofPrevious: null,
      help: "Separate browsers that opened any page.",
    },
    {
      label: "Looked at a product",
      count: productViewers,
      ofPrevious: pct(productViewers, visitors),
      help: "Opened a product page rather than only the home page.",
    },
    {
      label: "Reached checkout",
      count: checkoutReached,
      ofPrevious: pct(checkoutReached, productViewers),
      help: "Got as far as the payment form.",
    },
    {
      label: "Entered their details",
      count: ordersStarted,
      ofPrevious: pct(ordersStarted, checkoutReached),
      help: "Typed an email and pressed buy. From here on they are no longer anonymous.",
    },
    {
      label: "Paid",
      count: ordersPaid,
      ofPrevious: pct(ordersPaid, ordersStarted),
      help: "Money received.",
    },
  ];

  return {
    days,
    visitors,
    views,
    viewsPerVisitor: visitors === 0 ? 0 : Math.round((views / visitors) * 10) / 10,
    returning,
    funnel,
    topProducts: topN(productViews, 8),
    referrers: topN(referrers, 8),
    countries: topN(countries, 8),
    devices: topN(devices, 4),
    empty: false,
  };
}
