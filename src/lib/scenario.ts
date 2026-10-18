import type { DashboardData } from "./dashboard-types";

// The editable payload behind a Dashboard 2 scenario. Every figure the admin
// can type lives here; it is stored as JSON on DashboardScenario.data and
// converted to DashboardData for rendering by the shared <DashboardView>.
export type ScenarioPayload = {
  currency: string;
  rangeDays: number;
  sales: { value: number; prev: number };
  revenue: { value: number; prev: number };
  customers: { value: number; prev: number };
  conversion: { value: number; prev: number };
  chart: number[];
  overview: {
    totalSales: number;
    totalRevenue: number;
    customers: number;
    products: number;
    filesDownloaded: number;
  };
  topProducts: {
    name: string;
    sales: number;
    revenue: number;
    image?: string;
  }[];
  recentActivity: { title: string; subtitle: string; timeAgo: string }[];
};

// A populated starting point so a new scenario looks like a real dashboard.
export function defaultScenarioPayload(currency = "USD"): ScenarioPayload {
  return {
    currency,
    rangeDays: 30,
    sales: { value: 1000, prev: 679 },
    revenue: { value: 2700, prev: 1775 },
    customers: { value: 862, prev: 615 },
    conversion: { value: 3.7, prev: 3.0 },
    chart: [
      120, 90, 140, 110, 160, 130, 180, 150, 200, 170, 220, 190, 240, 210, 260,
      230, 250, 240, 280, 300,
    ],
    overview: {
      totalSales: 1005,
      totalRevenue: 2700,
      customers: 862,
      products: 18,
      filesDownloaded: 3421,
    },
    topProducts: [
      { name: "Inner Clarity – 30 Day Self Reflection Journal", sales: 612, revenue: 1560 },
      { name: "The Focus System", sales: 240, revenue: 720 },
      { name: "Morning Pages Template", sales: 153, revenue: 420 },
    ],
    recentActivity: [
      { title: "New sale", subtitle: "Inner Clarity – 30 Day Journal", timeAgo: "2m ago" },
      { title: "New sale", subtitle: "The Focus System", timeAgo: "1h ago" },
      { title: "New subscriber", subtitle: "someone@example.com", timeAgo: "3h ago" },
    ],
  };
}

function deltaPct(value: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((value - prev) / prev) * 100);
}

const DAY = 86_400_000;

/** Convert a saved scenario payload into the DashboardData the view renders. */
export function scenarioToDashboardData(p: ScenarioPayload): DashboardData {
  const cur = p.currency;
  const n = p.chart.length;
  const now = Date.now();
  // Spread the typed values across the range as timestamped points so the chart
  // can re-bucket them to day/month/year like the real dashboard.
  const points = p.chart.map((value, i) => {
    const daysBack = ((n - 1 - i) * p.rangeDays) / Math.max(1, n);
    return { t: now - daysBack * DAY, value };
  });

  return {
    sales: {
      value: p.sales.value,
      prev: p.sales.prev,
      deltaPct: deltaPct(p.sales.value, p.sales.prev),
    },
    revenues: [
      {
        currency: cur,
        value: p.revenue.value,
        prev: p.revenue.prev,
        deltaPct: deltaPct(p.revenue.value, p.revenue.prev),
      },
    ],
    customers: {
      value: p.customers.value,
      prev: p.customers.prev,
      deltaPct: deltaPct(p.customers.value, p.customers.prev),
    },
    conversion: {
      value: p.conversion.value,
      prev: p.conversion.prev,
      deltaPct: deltaPct(p.conversion.value, p.conversion.prev),
    },
    chart: [{ currency: cur, points }],
    overview: {
      totalSales: p.overview.totalSales,
      totalRevenues: [{ currency: cur, amount: p.overview.totalRevenue }],
      customers: p.overview.customers,
      products: p.overview.products,
      filesDownloaded: p.overview.filesDownloaded,
    },
    topProducts: p.topProducts.map((t) => ({
      name: t.name,
      sales: t.sales,
      revenue: t.revenue,
      currency: cur,
      image: t.image,
    })),
    recentActivity: p.recentActivity,
    rangeDays: p.rangeDays,
  };
}
