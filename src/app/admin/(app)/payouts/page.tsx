import Link from "next/link";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { fmtDate, fmtDateTime } from "@/lib/admin-format";
import { isRazorpayConfigured } from "@/lib/razorpay";
import {
  fetchRecon,
  fetchSettlements,
  totalRecon,
  type ReconItem,
  type Settlement,
} from "@/lib/settlements";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel, EmptyState, StatCard } from "@/components/admin/ui";
import { Table, Th, Td } from "@/components/admin/analytics/table";
import type { Currency } from "@/lib/constants";

export const metadata = { title: "Payouts" };

const IST_OFFSET_MS = (5 * 60 + 30) * 60_000;
/** Rows in the transaction table. The totals above it always cover the month. */
const MAX_ROWS = 150;

/** The IST month as unix seconds, which is the window Razorpay filters on. */
function istMonthRange(year: number, month: number) {
  const startMs = Date.UTC(year, month - 1, 1) - IST_OFFSET_MS;
  const endMs = Date.UTC(year, month, 1) - IST_OFFSET_MS - 1;
  return {
    from: Math.floor(startMs / 1000),
    to: Math.floor(endMs / 1000),
    start: new Date(startMs),
    end: new Date(endMs),
  };
}

/** Today's year/month in IST, so "this month" means the seller's month. */
function currentIstMonth() {
  const now = new Date(Date.now() + IST_OFFSET_MS);
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

function parseMonth(value: string | undefined) {
  const m = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (!m) return currentIstMonth();
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2999)
    return currentIstMonth();
  return { year, month };
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function shiftMonth(year: number, month: number, by: number) {
  const zero = year * 12 + (month - 1) + by;
  return { year: Math.floor(zero / 12), month: (zero % 12) + 1 };
}

function monthLabel(year: number, month: number) {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

const inr = (minor: number) => formatMoney(minor, "INR");
const ts = (seconds: number | null) =>
  seconds ? fmtDateTime(new Date(seconds * 1000)) : "-";

function StatusBadge({ status }: { status: string }) {
  if (status === "processed") return <Badge color="green">Processed</Badge>;
  if (status === "failed") return <Badge color="yellow">Failed</Badge>;
  return <Badge color="white">{status}</Badge>;
}

function ApiError({ error }: { error: string }) {
  return (
    <div className="flex items-start gap-2 rounded-2xl border border-[#ffc900] bg-[#ffc900]/10 p-4 text-sm text-[var(--admin-text)]">
      <span className="mt-0.5 flex-shrink-0 text-[#8a6d00]">
        <TriangleAlert size={16} />
      </span>
      <div>
        <p className="font-semibold">Razorpay didn&apos;t return settlement data</p>
        <p className="mt-1 text-[var(--admin-muted)]">{error}</p>
        <p className="mt-1 text-[var(--admin-muted)]">
          The Settlements API is available on Razorpay accounts in India,
          Malaysia and Singapore, and returns nothing in test mode - test
          payments are never settled to a bank.
        </p>
      </div>
    </div>
  );
}

function SettlementsTable({ items }: { items: Settlement[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Initiated</Th>
          <Th>UTR</Th>
          <Th>Status</Th>
          <Th right>Amount</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((s) => (
          <tr key={s.id}>
            <Td>{ts(s.created_at)}</Td>
            <Td>
              <span className="font-mono text-xs">{s.utr || "-"}</span>
            </Td>
            <Td>
              <StatusBadge status={s.status} />
            </Td>
            <Td right>
              <span className="font-semibold">{inr(s.amount)}</span>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function ReconTable({ items }: { items: ReconItem[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Settled</Th>
          <Th>Type</Th>
          <Th>Reference</Th>
          <Th right>Charged</Th>
          <Th right>Fee</Th>
          <Th right>of which GST</Th>
          <Th right>Net</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((r) => (
          <tr key={`${r.entity_id}-${r.created_at}`}>
            <Td>
              {r.settled ? (
                ts(r.settled_at)
              ) : (
                <Badge color="yellow">Not settled yet</Badge>
              )}
            </Td>
            <Td>
              {r.type}
              {r.method ? (
                <span className="text-[var(--admin-muted)]"> · {r.method}</span>
              ) : null}
            </Td>
            <Td>
              <span className="font-mono text-xs">{r.entity_id}</span>
            </Td>
            <Td right>{r.credit > 0 ? inr(r.amount) : "-"}</Td>
            <Td right>{r.fee ? inr(r.fee) : "-"}</Td>
            <Td right>{r.tax ? inr(r.tax) : "-"}</Td>
            <Td right>
              <span className="font-semibold">
                {r.debit > 0 ? `-${inr(r.debit)}` : inr(r.credit)}
              </span>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export default async function AdminPayouts({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const { year, month } = parseMonth(m);
  const range = istMonthRange(year, month);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const now = currentIstMonth();
  // There is nothing to settle in a month that hasn't happened, so the forward
  // link stops at the current one.
  const hasNext = next.year * 12 + next.month <= now.year * 12 + now.month;

  // Our own record of what buyers were charged in this window. Kept separate
  // from Razorpay's numbers on purpose: when the two disagree, seeing both is
  // the whole point.
  const ourOrders = await prisma.order.groupBy({
    by: ["currency"],
    where: {
      status: "paid",
      paidAt: { gte: range.start, lte: range.end },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });

  const configured = isRazorpayConfigured();
  const [settlements, recon] = configured
    ? await Promise.all([
        fetchSettlements({ from: range.from, to: range.to, count: 100 }),
        fetchRecon({ year, month }),
      ])
    : [null, null];

  const totals = recon?.ok ? totalRecon(recon.items) : null;
  const settledToBank =
    settlements?.ok
      ? settlements.items
          .filter((s) => s.status !== "failed")
          .reduce((sum, s) => sum + s.amount, 0)
      : 0;

  const transferCount = settlements?.ok ? settlements.items.length : 0;
  const transferCountLabel = `${transferCount} ${
    transferCount === 1 ? "transfer" : "transfers"
  } initiated this month`;

  const navLink =
    "inline-flex items-center gap-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-1.5 text-sm font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-hover)]";

  return (
    <div>
      <PageHeader
        title="Payouts"
        subtitle="When Razorpay actually moved money to your bank, and what it kept on the way. Every figure here is Razorpay's own, pulled live - this is what to reconcile against at tax time."
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link href={`/admin/payouts?m=${monthKey(prev.year, prev.month)}`} className={navLink}>
          <ChevronLeft size={16} /> {monthLabel(prev.year, prev.month)}
        </Link>
        <span className="text-base font-bold text-[var(--admin-text)]">
          {monthLabel(year, month)}
        </span>
        {hasNext && (
          <Link
            href={`/admin/payouts?m=${monthKey(next.year, next.month)}`}
            className={navLink}
          >
            {monthLabel(next.year, next.month)} <ChevronRight size={16} />
          </Link>
        )}
        <span className="text-xs text-[var(--admin-muted)]">
          {fmtDate(range.start)} - {fmtDate(range.end)} (IST)
        </span>
      </div>

      {!configured ? (
        <EmptyState>
          Razorpay isn&apos;t configured, so there are no settlements to read.
          Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET and redeploy.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {totals && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Settled to bank"
                value={inr(settledToBank)}
                sub={transferCountLabel}
              />
              <StatCard
                label="Charged to buyers"
                value={inr(totals.gross)}
                sub="Gross, before Razorpay's cut"
              />
              <StatCard
                label="Razorpay's cut"
                value={inr(totals.fee)}
                sub={`Includes ${inr(totals.tax)} GST - not on top of it`}
              />
              <StatCard
                label="Awaiting settlement"
                value={inr(totals.unsettledCredit)}
                sub={`${totals.unsettledCount} ${totals.unsettledCount === 1 ? "transaction" : "transactions"} captured, not yet paid out`}
              />
            </div>
          )}

          {settlements && !settlements.ok && <ApiError error={settlements.error} />}
          {recon && !recon.ok && !(settlements && !settlements.ok) && (
            <ApiError error={recon.error} />
          )}

          <Panel
            title="Bank transfers"
            desc="One row per settlement Razorpay initiated. The UTR is what your bank statement shows."
          >
            {!settlements?.ok ? (
              <p className="text-sm text-[var(--admin-muted)]">
                Couldn&apos;t load settlements for this month.
              </p>
            ) : settlements.items.length === 0 ? (
              <p className="text-sm text-[var(--admin-muted)]">
                No settlements were initiated in {monthLabel(year, month)}.
              </p>
            ) : (
              <SettlementsTable items={settlements.items} />
            )}
          </Panel>

          <Panel
            title="Transactions behind those transfers"
            desc="Razorpay's reconciliation report: every payment, refund and adjustment in this settlement period. Net is what was charged minus Razorpay's fee - and the GST column is the part of that fee that is tax, not a further deduction."
          >
            {!recon?.ok ? (
              <p className="text-sm text-[var(--admin-muted)]">
                Couldn&apos;t load the reconciliation report for this month.
              </p>
            ) : recon.items.length === 0 ? (
              <p className="text-sm text-[var(--admin-muted)]">
                Nothing settled in {monthLabel(year, month)}.
              </p>
            ) : (
              <>
                <ReconTable items={recon.items.slice(0, MAX_ROWS)} />
                {recon.items.length > MAX_ROWS && (
                  <p className="mt-3 text-xs text-[var(--admin-muted)]">
                    Showing the first {MAX_ROWS} of {recon.items.length}{" "}
                    transactions. The totals above cover all of them.
                  </p>
                )}
                {totals && totals.debit > 0 && (
                  <p className="mt-3 text-xs text-[var(--admin-muted)]">
                    {inr(totals.debit)} went back out as refunds, chargebacks or
                    adjustments, so the net credited is {inr(totals.net)}.
                  </p>
                )}
              </>
            )}
          </Panel>
        </div>
      )}

      <Panel
        className="mt-6"
        title="Your own records"
        desc="What this store recorded as paid in the same window. Razorpay converts USD payments to INR before settling, so the two sides won't add up to the same number - a large gap in the INR line is the one worth chasing."
      >
        {ourOrders.length === 0 ? (
          <p className="text-sm text-[var(--admin-muted)]">
            No paid orders in {monthLabel(year, month)}.
          </p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {ourOrders.map((row) => (
              <li key={row.currency} className="flex justify-between">
                <span className="text-[var(--admin-muted)]">
                  {row._count._all} paid order
                  {row._count._all === 1 ? "" : "s"} in {row.currency}
                </span>
                <span className="font-semibold text-[var(--admin-text)]">
                  {formatMoney(row._sum.amount ?? 0, row.currency as Currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
