// Pure types + constants for the dashboard, safe to import from client
// components. Kept separate from dashboard-data.ts (which imports Prisma) so a
// "use client" module can pull RANGE_OPTIONS without dragging server-only Node
// modules into the browser bundle.

export type DeltaStat = { value: number; prev: number; deltaPct: number | null };
export type RevenueStat = DeltaStat & { currency: string };
// Each point carries a timestamp (ms) so the chart can re-bucket to
// day/month/year on the client. Value is in major units of `currency`.
export type ChartPoint = { t: number; value: number };
export type ChartSeries = {
  currency: string;
  points: ChartPoint[];
};
export type OverviewRevenue = { currency: string; amount: number };
export type TopProduct = {
  name: string;
  sales: number;
  revenue: number;
  currency: string;
  image?: string; // square cover image URL; falls back to a placeholder
};
export type ActivityItem = { title: string; subtitle: string; timeAgo: string };

export type DashboardData = {
  sales: DeltaStat;
  revenues: RevenueStat[];
  customers: DeltaStat;
  conversion: DeltaStat; // percentage points, e.g. 3.7
  chart: ChartSeries[];
  overview: {
    totalSales: number;
    totalRevenues: OverviewRevenue[];
    customers: number;
    products: number;
    filesDownloaded: number;
  };
  topProducts: TopProduct[];
  recentActivity: ActivityItem[];
  rangeDays: number;
};

export const RANGE_OPTIONS = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 90 days" },
  { days: 365, label: "Last 12 months" },
] as const;
