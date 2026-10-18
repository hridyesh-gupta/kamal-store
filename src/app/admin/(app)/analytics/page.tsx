import Link from "next/link";
import {
  ShoppingCart,
  Wallet,
  Users,
  Package,
  Download,
  ChevronRight,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { StatCard } from "@/components/admin/ui";

export const metadata = { title: "Analytics" };

const REPORTS = [
  { href: "/admin/analytics/sales", icon: ShoppingCart, title: "Sales", desc: "Every paid order - product, customer, amount & time" },
  { href: "/admin/analytics/revenue?cur=inr", icon: Wallet, title: "Revenue (₹)", desc: "INR revenue by product, and every payment" },
  { href: "/admin/analytics/revenue?cur=usd", icon: Wallet, title: "Revenue ($)", desc: "USD revenue by product, and every payment" },
  { href: "/admin/analytics/customers", icon: Users, title: "Customers", desc: "Checkout details, join date & spend" },
  { href: "/admin/analytics/products", icon: Package, title: "Products", desc: "Prices, status & paid sales" },
  { href: "/admin/analytics/downloads", icon: Download, title: "Downloads", desc: "Every file & link opened, by whom & when" },
];

export default async function AnalyticsPage() {
  const now = new Date();
  const day = 86_400_000;
  const since7 = new Date(now.getTime() - 7 * day);
  const since14 = new Date(now.getTime() - 14 * day);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [
    totalViews,
    uniqueVisitorRows,
    views7,
    viewsToday,
    paidOrders,
    topViewed,
    topSold,
    topRefs,
    recentVisits,
  ] = await Promise.all([
    prisma.visit.count(),
    prisma.visit.findMany({ distinct: ["visitorId"], select: { visitorId: true } }),
    prisma.visit.count({ where: { createdAt: { gte: since7 } } }),
    prisma.visit.count({ where: { createdAt: { gte: startToday } } }),
    prisma.order.findMany({
      where: { status: "paid" },
      select: { amount: true, currency: true },
    }),
    prisma.visit.groupBy({
      by: ["productId"],
      where: { productId: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { productId: "desc" } },
      take: 5,
    }),
    prisma.order.groupBy({
      by: ["productId"],
      where: { status: "paid" },
      _count: { _all: true },
      orderBy: { _count: { productId: "desc" } },
      take: 5,
    }),
    prisma.visit.groupBy({
      by: ["referrer"],
      _count: { _all: true },
      orderBy: { _count: { referrer: "desc" } },
      take: 6,
    }),
    prisma.visit.findMany({
      where: { createdAt: { gte: since14 } },
      select: { createdAt: true },
    }),
  ]);

  const uniqueVisitors = uniqueVisitorRows.length;
  const sales = paidOrders.length;
  const revInr = paidOrders.filter((o) => o.currency === "INR").reduce((a, o) => a + o.amount, 0);
  const revUsd = paidOrders.filter((o) => o.currency === "USD").reduce((a, o) => a + o.amount, 0);
  const conversion =
    uniqueVisitors > 0 ? ((sales / uniqueVisitors) * 100).toFixed(1) : "0.0";

  const ids = Array.from(
    new Set(
      [...topViewed, ...topSold]
        .map((r) => r.productId)
        .filter((x): x is string => Boolean(x))
    )
  );
  const products = await prisma.product.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const nameOf = (id: string | null) =>
    products.find((p) => p.id === id)?.name ?? "-";

  const buckets = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(startToday.getTime() - (13 - i) * day);
    return { date: d, count: 0 };
  });
  for (const v of recentVisits) {
    const idx = Math.floor((v.createdAt.getTime() - since14.getTime()) / day);
    if (idx >= 0 && idx < 14) buckets[idx].count++;
  }
  const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

  const panel =
    "rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--admin-text)]">Analytics</h1>
        <p className="mt-1 text-sm text-[var(--admin-muted)]">
          Traffic and sales at a glance, open a report below for the full detail.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Views" value={String(totalViews)} sub={`${viewsToday} today`} />
        <StatCard label="Unique visitors" value={String(uniqueVisitors)} />
        <StatCard label="Views (7d)" value={String(views7)} />
        <StatCard label="Sales" value={String(sales)} />
        <StatCard label="Revenue" value={formatMoney(revInr, "INR")} sub={formatMoney(revUsd, "USD")} />
        <StatCard label="Conversion" value={`${conversion}%`} sub="sales / visitor" />
      </div>

      {/* Detailed reports */}
      <div>
        <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
          Detailed reports
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {REPORTS.map((r) => {
            const Icon = r.icon;
            return (
              <Link
                key={r.href}
                href={r.href}
                className="group flex items-center gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 transition-colors hover:bg-[var(--admin-hover)]"
              >
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[#ff90e8]/15 text-[#c026a0]">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[var(--admin-text)]">
                    {r.title}
                  </div>
                  <div className="truncate text-xs text-[var(--admin-muted)]">
                    {r.desc}
                  </div>
                </div>
                <ChevronRight size={16} className="text-[var(--admin-muted)]" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* 14-day views */}
      <section className={panel}>
        <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
          Views · last 14 days
        </h2>
        <div className="flex h-32 items-end gap-1.5">
          {buckets.map((b, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t-[3px] bg-[#ff90e8]"
                style={{ height: `${(b.count / maxBucket) * 100}%` }}
                title={`${b.count} views`}
              />
              <span className="text-[10px] text-[var(--admin-muted)]">
                {b.date.getDate()}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className={panel}>
          <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
            Most viewed
          </h2>
          {topViewed.length === 0 ? (
            <p className="text-sm text-[var(--admin-muted)]">No views yet.</p>
          ) : (
            <ol className="flex flex-col gap-2 text-sm text-[var(--admin-text)]">
              {topViewed.map((r) => (
                <li key={r.productId} className="flex justify-between gap-2">
                  <span className="truncate">{nameOf(r.productId)}</span>
                  <span className="font-bold">{r._count._all}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={panel}>
          <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
            Best sellers
          </h2>
          {topSold.length === 0 ? (
            <p className="text-sm text-[var(--admin-muted)]">No sales yet.</p>
          ) : (
            <ol className="flex flex-col gap-2 text-sm text-[var(--admin-text)]">
              {topSold.map((r) => (
                <li key={r.productId} className="flex justify-between gap-2">
                  <span className="truncate">{nameOf(r.productId)}</span>
                  <span className="font-bold">{r._count._all} sold</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={panel}>
          <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
            Top sources
          </h2>
          {topRefs.length === 0 ? (
            <p className="text-sm text-[var(--admin-muted)]">No traffic yet.</p>
          ) : (
            <ol className="flex flex-col gap-2 text-sm text-[var(--admin-text)]">
              {topRefs.map((r, i) => {
                let label = "Direct / none";
                if (r.referrer) {
                  try {
                    label = new URL(r.referrer).hostname;
                  } catch {
                    label = r.referrer;
                  }
                }
                return (
                  <li key={i} className="flex justify-between gap-2">
                    <span className="truncate">{label}</span>
                    <span className="font-bold">{r._count._all}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
