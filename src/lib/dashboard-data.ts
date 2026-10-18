import { prisma } from "./prisma";
import type {
  DashboardData,
  DeltaStat,
  RevenueStat,
  ChartSeries,
  OverviewRevenue,
  TopProduct,
  ActivityItem,
} from "./dashboard-types";

// Computes the real dashboard from the DB. Shared types + RANGE_OPTIONS live in
// ./dashboard-types so client components can import them without pulling Prisma.

function deltaPct(value: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((value - prev) / prev) * 100);
}

function timeAgo(date: Date): string {
  const s = Math.floor((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const DAY = 86_400_000;
const CURRENCIES = ["INR", "USD"] as const;

/** Compute the real dashboard from orders, visits, buyers and downloads. */
export async function computeRealDashboard(
  rangeDays: number
): Promise<DashboardData> {
  const now = new Date();
  const startCur = new Date(now.getTime() - rangeDays * DAY);
  const startPrev = new Date(now.getTime() - 2 * rangeDays * DAY);

  const [windowOrders, windowVisits, allPaid, products, downloads] =
    await Promise.all([
      prisma.order.findMany({
        where: { status: "paid", createdAt: { gte: startPrev } },
        select: {
          amount: true,
          currency: true,
          createdAt: true,
          buyerId: true,
          productId: true,
        },
      }),
      prisma.visit.findMany({
        where: { createdAt: { gte: startPrev } },
        select: { visitorId: true, createdAt: true },
      }),
      prisma.order.findMany({
        where: { status: "paid" },
        orderBy: { createdAt: "desc" },
        select: {
          amount: true,
          currency: true,
          createdAt: true,
          buyerId: true,
          productId: true,
        },
      }),
      prisma.product.findMany({
        select: { id: true, name: true, coverImageUrl: true },
      }),
      prisma.downloadToken.aggregate({ _sum: { downloadCount: true } }),
    ]);

  const byId = new Map(products.map((p) => [p.id, p]));
  const nameById = new Map(products.map((p) => [p.id, p.name]));
  const inCur = (d: Date) => d >= startCur;
  const curOrders = windowOrders.filter((o) => inCur(o.createdAt));
  const prevOrders = windowOrders.filter((o) => !inCur(o.createdAt));

  // Sales count
  const sales: DeltaStat = {
    value: curOrders.length,
    prev: prevOrders.length,
    deltaPct: deltaPct(curOrders.length, prevOrders.length),
  };

  // Revenue per currency (major units)
  const sumMajor = (rows: typeof windowOrders, cur: string) =>
    rows
      .filter((o) => o.currency === cur)
      .reduce((a, o) => a + o.amount, 0) / 100;
  const revenues: RevenueStat[] = CURRENCIES.map((cur) => {
    const value = sumMajor(curOrders, cur);
    const prev = sumMajor(prevOrders, cur);
    return { currency: cur, value, prev, deltaPct: deltaPct(value, prev) };
  });

  // Customers (distinct paying buyers)
  const distinct = (rows: typeof windowOrders) =>
    new Set(rows.map((o) => o.buyerId)).size;
  const customers: DeltaStat = {
    value: distinct(curOrders),
    prev: distinct(prevOrders),
    deltaPct: deltaPct(distinct(curOrders), distinct(prevOrders)),
  };

  // Conversion = paid orders / unique visitors, as a percentage
  const uv = (rows: typeof windowVisits) =>
    new Set(rows.map((v) => v.visitorId)).size;
  const uvCur = uv(windowVisits.filter((v) => inCur(v.createdAt)));
  const uvPrev = uv(windowVisits.filter((v) => !inCur(v.createdAt)));
  const convCur = uvCur ? (curOrders.length / uvCur) * 100 : 0;
  const convPrev = uvPrev ? (prevOrders.length / uvPrev) * 100 : 0;
  const conversion: DeltaStat = {
    value: Math.round(convCur * 10) / 10,
    prev: Math.round(convPrev * 10) / 10,
    deltaPct: deltaPct(convCur, convPrev),
  };

  // Sales-over-time chart: one point PER DAY per currency (major units). The
  // client re-buckets to day/month/year, so we always emit daily resolution.
  const days = Math.max(1, Math.round(rangeDays));
  const dayStart = new Date(startCur);
  dayStart.setHours(0, 0, 0, 0);
  const chart: ChartSeries[] = CURRENCIES.map((cur) => {
    const points = Array.from({ length: days }, (_, i) => {
      const from = dayStart.getTime() + i * DAY;
      const to = from + DAY;
      const value =
        curOrders
          .filter(
            (o) =>
              o.currency === cur &&
              o.createdAt.getTime() >= from &&
              o.createdAt.getTime() < to
          )
          .reduce((a, o) => a + o.amount, 0) / 100;
      return { t: from, value };
    });
    return { currency: cur, points };
  });

  // Overview (all time)
  const totalRevenues: OverviewRevenue[] = CURRENCIES.map((cur) => ({
    currency: cur,
    amount: sumMajor(allPaid, cur),
  }));

  // Top products by sales count (all time); revenue shown in its bigger currency
  const agg = new Map<string, { sales: number; inr: number; usd: number }>();
  for (const o of allPaid) {
    const e = agg.get(o.productId) ?? { sales: 0, inr: 0, usd: 0 };
    e.sales += 1;
    if (o.currency === "INR") e.inr += o.amount / 100;
    else e.usd += o.amount / 100;
    agg.set(o.productId, e);
  }
  const topProducts: TopProduct[] = [...agg.entries()]
    .sort((a, b) => b[1].sales - a[1].sales)
    .slice(0, 5)
    .map(([id, e]) => {
      const useInr = e.inr >= e.usd;
      return {
        name: byId.get(id)?.name ?? "Unknown product",
        sales: e.sales,
        revenue: useInr ? e.inr : e.usd,
        currency: useInr ? "INR" : "USD",
        image: byId.get(id)?.coverImageUrl || undefined,
      };
    });

  // Recent activity: latest paid orders
  const recentActivity: ActivityItem[] = allPaid.slice(0, 6).map((o) => ({
    title: "New sale",
    subtitle: nameById.get(o.productId) ?? "Product",
    timeAgo: timeAgo(o.createdAt),
  }));

  return {
    sales,
    revenues,
    customers,
    conversion,
    chart,
    overview: {
      totalSales: allPaid.length,
      totalRevenues,
      customers: new Set(allPaid.map((o) => o.buyerId)).size,
      products: products.length,
      filesDownloaded: downloads._sum.downloadCount ?? 0,
    },
    topProducts,
    recentActivity,
    rangeDays,
  };
}
