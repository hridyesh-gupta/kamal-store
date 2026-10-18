import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { tableNav, type SearchParams } from "@/lib/table-params";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader, StatCard } from "@/components/admin/ui";
import {
  getSalesPage,
  salesSummary,
  SalesTable,
  SALE_SORTS,
} from "@/components/admin/reports/sales-report";
import {
  StatusFilter,
  parseStatusParam,
  statusCopy,
} from "@/components/admin/reports/status-filter";

export const metadata = { title: "Sales" };

export default async function AdminSales({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const status = parseStatusParam(
    typeof sp.status === "string" ? sp.status : undefined
  );
  const nav = tableNav({
    basePath: "/admin/sales",
    searchParams: sp,
    sorts: SALE_SORTS,
    defaultSort: "date",
  });
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [{ rows, total }, summary] = await Promise.all([
    getSalesPage(status, nav, q),
    salesSummary(status),
  ]);
  const copy = statusCopy(status);

  // Money is always the paid rows only, so the revenue cards never move when
  // the filter does. On an unpaid view they'd all read zero, which says
  // nothing - what matters there is how much is sitting uncollected.
  const showUnpaidValue = status === "created" || status === "failed";

  // What the add-ons brought in, in whichever currencies they were sold.
  const bumpMoney =
    [
      summary.bumps.inr > 0 ? formatMoney(summary.bumps.inr, "INR") : "",
      summary.bumps.usd > 0 ? formatMoney(summary.bumps.usd, "USD") : "",
    ]
      .filter(Boolean)
      .join(" · ") || "add-ons taken at checkout";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sales" subtitle={copy.subtitle} />

      {/* Support starts here: a buyer writes in with an order number, a
          payment id off their bank statement, or just their email. */}
      <form method="get" className="flex flex-wrap items-center gap-2">
        {status !== "paid" && (
          <input type="hidden" name="status" value={status} />
        )}
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Search orders"
          placeholder="Order number, Razorpay payment id, licence key or email"
          className="min-w-64 flex-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-2 text-sm text-[var(--admin-text)] outline-none focus:border-[var(--admin-text)]"
        />
        <button type="submit" className={buttonClasses({ size: "sm" })}>
          Search
        </button>
        {q && (
          <Link
            href={status === "paid" ? "/admin/sales" : `/admin/sales?status=${status}`}
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            Clear
          </Link>
        )}
      </form>

      {q ? (
        <p className="text-sm text-[var(--admin-muted)]">
          Every order matching <strong>{q}</strong>, whatever its status.
        </p>
      ) : (
        <StatusFilter current={status} />
      )}

      {q ? null : showUnpaidValue ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label={copy.countLabel}
            value={summary.filtered.count.toLocaleString("en-IN")}
          />
          <StatCard
            label="Uncollected (₹)"
            value={formatMoney(summary.filtered.inr, "INR")}
            sub="what these orders would have been worth"
          />
          <StatCard
            label="Uncollected ($)"
            value={formatMoney(summary.filtered.usd, "USD")}
            sub="what these orders would have been worth"
          />
          <StatCard
            label="People"
            value={summary.filtered.people.toLocaleString("en-IN")}
            sub="you have an email address for each"
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label={copy.countLabel}
            value={summary.filtered.count.toLocaleString("en-IN")}
          />
          <StatCard
            label="Revenue (₹)"
            value={formatMoney(summary.paid.inr, "INR")}
          />
          <StatCard
            label="Revenue ($)"
            value={formatMoney(summary.paid.usd, "USD")}
          />
          <StatCard
            label="Customers"
            value={summary.paid.customers.toLocaleString("en-IN")}
            sub="distinct paying buyers"
          />
          {/* Bumps are paid orders like any other, so they are inside the
              revenue above; this says how much of it they are. */}
          <StatCard
            label="Order bumps"
            value={summary.bumps.count.toLocaleString("en-IN")}
            sub={bumpMoney}
          />
        </div>
      )}

      <SalesTable
        rows={rows}
        total={total}
        nav={nav}
        showStatus={status === "all" || Boolean(q)}
        empty={q ? `Nothing matches "${q}".` : copy.empty}
      />

      <div>
        <Link
          href="/admin/analytics"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#c026a0] hover:underline"
        >
          Revenue, downloads and traffic reports <ChevronRight size={15} />
        </Link>
      </div>
    </div>
  );
}
