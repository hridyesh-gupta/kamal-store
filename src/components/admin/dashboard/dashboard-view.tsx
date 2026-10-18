import Link from "next/link";
import {
  ShoppingCart,
  Wallet,
  Users,
  TrendingUp,
  Package,
  Download,
  ChevronRight,
} from "lucide-react";
import type { DashboardData } from "@/lib/dashboard-types";
import { dashCurrency, formatDashMoney } from "@/lib/dashboard-currencies";
import { SalesChart } from "./sales-chart";

// Presentational dashboard used by BOTH the real Home page and the editable
// Dashboard 2 (fed a scenario). No edit affordances live here, so the twin
// looks identical to the real thing.
export function DashboardView({
  data,
  greeting,
  subtitle,
  headerRight,
  overviewHref,
  overviewLinks,
}: {
  data: DashboardData;
  greeting?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  overviewHref?: string;
  overviewLinks?: boolean;
}) {
  const rangeLabel = `previous ${data.rangeDays} days`;

  return (
    <div className="flex flex-col gap-6">
      {(greeting || headerRight) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--admin-text)]">
              {greeting}
            </h1>
            {subtitle && (
              <p className="mt-1 text-sm text-[var(--admin-muted)]">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<ShoppingCart size={18} />}
          label="Sales"
          value={data.sales.value.toLocaleString("en-US")}
          deltaPct={data.sales.deltaPct}
          sub={`from ${data.sales.prev.toLocaleString("en-US")} · ${rangeLabel}`}
        />
        {data.revenues.map((r) => (
          <StatCard
            key={r.currency}
            icon={<Wallet size={18} />}
            label={`Revenue (${dashCurrency(r.currency).symbol})`}
            value={formatDashMoney(r.value, r.currency)}
            deltaPct={r.deltaPct}
            sub={`from ${formatDashMoney(r.prev, r.currency)} · ${rangeLabel}`}
          />
        ))}
        <StatCard
          icon={<Users size={18} />}
          label="Customers"
          value={data.customers.value.toLocaleString("en-US")}
          deltaPct={data.customers.deltaPct}
          sub={`from ${data.customers.prev.toLocaleString("en-US")} · ${rangeLabel}`}
        />
        <StatCard
          icon={<TrendingUp size={18} />}
          label="Conversion rate"
          value={`${data.conversion.value}%`}
          deltaPct={data.conversion.deltaPct}
          sub={`from ${data.conversion.prev}% · ${rangeLabel}`}
        />
      </div>

      {/* Chart + overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SalesChart series={data.chart} />
        </div>
        <OverviewPanel
          data={data}
          overviewHref={overviewHref}
          linkBase={overviewLinks ? "/admin/analytics" : undefined}
        />
      </div>

      {/* Top products + recent activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <TopProducts data={data} />
        <RecentActivity data={data} />
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  deltaPct,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  deltaPct: number | null;
  sub: string;
}) {
  const up = (deltaPct ?? 0) >= 0;
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5">
      <div className="flex items-start justify-between">
        <span className="text-sm font-medium text-[var(--admin-muted)]">
          {label}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff90e8]/15 text-[#c026a0]">
          {icon}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-3xl font-bold tracking-tight text-[var(--admin-text)]">
          {value}
        </span>
        {deltaPct !== null && (
          <span
            className={`text-sm font-semibold ${up ? "text-[#1f9d55]" : "text-[#dc341e]"
              }`}
          >
            {up ? "↑" : "↓"}
            {Math.abs(deltaPct)}%
          </span>
        )}
      </div>
      <div className="mt-2 text-xs text-[var(--admin-muted)]">{sub}</div>
    </div>
  );
}

function OverviewPanel({
  data,
  overviewHref,
  linkBase,
}: {
  data: DashboardData;
  overviewHref?: string;
  linkBase?: string;
}) {
  const rows: {
    icon: React.ReactNode;
    label: string;
    value: string;
    href?: string;
  }[] = [
      {
        icon: <ShoppingCart size={16} />,
        label: "Total sales",
        value: data.overview.totalSales.toLocaleString("en-US"),
        href: linkBase ? `${linkBase}/sales` : undefined,
      },
      ...data.overview.totalRevenues.map((r) => ({
        icon: <Wallet size={16} />,
        label: `Total revenue (${dashCurrency(r.currency).symbol})`,
        value: formatDashMoney(r.amount, r.currency),
        href: linkBase
          ? `${linkBase}/revenue?cur=${r.currency.toLowerCase()}`
          : undefined,
      })),
      {
        icon: <Users size={16} />,
        label: "Customers",
        value: data.overview.customers.toLocaleString("en-US"),
        href: linkBase ? `${linkBase}/customers` : undefined,
      },
      {
        icon: <Package size={16} />,
        label: "Products",
        value: data.overview.products.toLocaleString("en-US"),
        href: linkBase ? `${linkBase}/products` : undefined,
      },
      {
        icon: <Download size={16} />,
        label: "Files downloaded",
        value: data.overview.filesDownloaded.toLocaleString("en-US"),
        href: linkBase ? `${linkBase}/downloads` : undefined,
      },
    ];
  const rowCls =
    "flex items-center justify-between gap-3 border-t border-[var(--admin-border)] py-3 first:border-t-0";
  const left = (r: (typeof rows)[number]) => (
    <span className="flex items-center gap-2.5 text-sm text-[var(--admin-text)]">
      <span className="text-[#c026a0]">{r.icon}</span>
      {r.label}
    </span>
  );
  const right = (r: (typeof rows)[number]) => (
    <span className="flex items-center gap-1 text-sm font-semibold text-[var(--admin-text)]">
      {r.value}
      <ChevronRight size={15} className="text-[var(--admin-muted)]" />
    </span>
  );
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5">
      <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
        Your overview
      </h2>
      <div className="flex flex-col">
        {rows.map((r, i) =>
          r.href ? (
            <Link
              key={i}
              href={r.href}
              className={`${rowCls} -mx-2 rounded-lg px-2 hover:bg-[var(--admin-hover)]`}
            >
              {left(r)}
              {right(r)}
            </Link>
          ) : (
            <div key={i} className={rowCls}>
              {left(r)}
              {right(r)}
            </div>
          )
        )}
      </div>
      {overviewHref && (
        <a
          href={overviewHref}
          className="mt-3 inline-block text-sm font-semibold text-[#c026a0] hover:underline"
        >
          View detailed analytics →
        </a>
      )}
    </div>
  );
}

function TopProducts({ data }: { data: DashboardData }) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 lg:col-span-2">
      <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
        Top products
      </h2>
      {data.topProducts.length === 0 ? (
        <p className="py-6 text-sm text-[var(--admin-muted)]">No sales yet.</p>
      ) : (
        <div className="flex flex-col">
          {data.topProducts.map((p, i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-t border-[var(--admin-border)] py-3 first:border-t-0"
            >
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.image}
                  alt=""
                  className="h-10 w-10 flex-shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span className="h-10 w-10 flex-shrink-0 rounded-lg bg-[#ff90e8]/20" />
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--admin-text)]">
                {p.name}
              </span>
              <span className="text-sm text-[var(--admin-muted)]">
                {p.sales.toLocaleString("en-US")} sales
              </span>
              <span className="w-24 text-right text-sm font-semibold text-[var(--admin-text)]">
                {formatDashMoney(p.revenue, p.currency)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RecentActivity({ data }: { data: DashboardData }) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5">
      <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
        Recent activity
      </h2>
      {data.recentActivity.length === 0 ? (
        <p className="py-6 text-sm text-[var(--admin-muted)]">
          Nothing yet, sales will show up here.
        </p>
      ) : (
        <div className="flex flex-col">
          {data.recentActivity.map((a, i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-t border-[var(--admin-border)] py-3 first:border-t-0"
            >
              <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#ff90e8]/15 text-[#c026a0]">
                <ShoppingCart size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-[var(--admin-text)]">
                  {a.title}
                </div>
                <div className="truncate text-xs text-[var(--admin-muted)]">
                  {a.subtitle}
                </div>
              </div>
              <span className="flex-shrink-0 text-xs text-[var(--admin-muted)]">
                {a.timeAgo}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
