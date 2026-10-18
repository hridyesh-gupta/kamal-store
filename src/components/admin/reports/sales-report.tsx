import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { fmtDateTime, fmtAge } from "@/lib/admin-format";
import type { Currency } from "@/lib/constants";
import { orderStatusMeta, type OrderStatus } from "@/lib/order-status";
import { displaySource, orderSourceMeta } from "@/lib/order-source";
import type { SortDir, SortSpec, TableNav } from "@/lib/table-params";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Empty, Pager } from "@/components/admin/analytics/table";

export type SaleRow = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: Date;
  paidAt: Date | null;
  provider: string;
  providerPaymentId: string;
  paymentMethod: string;
  /** "direct", "upsell", "cross_sell" or "order_bump". */
  source: string;
  /** Set when this row is an order bump, charged inside another order's payment. */
  parentOrderId: string | null;
  parentOrder: { product: { name: string } | null } | null;
  product: { name: string } | null;
  buyer: { email: string; name: string; phone: string } | null;
};

/** The columns Sales can be ordered by, each with the direction it opens in. */
export const SALE_SORTS: SortSpec = {
  date: "desc",
  product: "asc",
  customer: "asc",
  amount: "desc",
  status: "asc",
};

function salesOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "product":
      return [{ product: { name: dir } }];
    case "customer":
      return [{ buyer: { email: dir } }];
    case "amount":
      return [{ amount: dir }];
    case "status":
      return [{ status: dir }];
    default:
      // An unpaid order has no paidAt, so it dates from when it was tried.
      return [{ paidAt: dir }, { createdAt: dir }];
  }
}

/**
 * One page of orders. Shared by Sales and Analytics → Sales.
 *
 * Defaults to paid only, which is what a "sales" list has always meant here.
 * Pass a status to look at the other three: abandoned checkouts, declined
 * payments and refunds were previously invisible everywhere in the admin, even
 * though the Help screen counted them.
 *
 * Order bumps are ordinary paid orders hanging off their parent, so they are
 * in this list like everything else. The table marks them and names what they
 * were added to, because the money is real but the sale was someone else's.
 */
export async function getSalesPage(
  status: OrderStatus | "all",
  nav: TableNav,
  /** Order number, payment id, licence key, email or product name. */
  search = ""
): Promise<{ rows: SaleRow[]; total: number }> {
  const term = search.trim();
  // A search looks at every order whatever the tab says: hunting for an order
  // number on the "paid" tab and being told there is nothing, because the
  // payment failed, is exactly the case support is for.
  const like = { contains: term, mode: "insensitive" as const };
  const where = term
    ? {
        OR: [
          { id: term },
          { providerPaymentId: term },
          { providerOrderId: term },
          { licenseKey: term },
          { buyer: { email: like } },
          { product: { name: like } },
        ],
      }
    : status === "all"
      ? {}
      : { status };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: salesOrderBy(nav.params.sort, nav.params.dir),
      skip: nav.params.skip,
      take: nav.params.take,
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        createdAt: true,
        paidAt: true,
        provider: true,
        providerPaymentId: true,
        paymentMethod: true,
        source: true,
        parentOrderId: true,
        parentOrder: { select: { product: { select: { name: true } } } },
        product: { select: { name: true } },
        buyer: { select: { email: true, name: true, phone: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);
  return { rows, total };
}

export type SalesSummary = {
  /** Money always counts paid orders only, whatever the filter is showing. */
  paid: { count: number; inr: number; usd: number; customers: number };
  /** The paid rows that are order bumps, i.e. add-ons taken at checkout. */
  bumps: { count: number; inr: number; usd: number };
  /** The rows the current filter holds, for the count and uncollected cards. */
  filtered: { count: number; inr: number; usd: number; people: number };
};

type Grouped = {
  currency: string;
  _sum: { amount: number | null };
  _count: { _all: number };
};

/**
 * The cards above the table, counted in the database rather than from the rows
 * on screen: a revenue figure that changes when you turn to page 2 is a
 * revenue figure nobody can trust.
 */
export async function salesSummary(
  status: OrderStatus | "all"
): Promise<SalesSummary> {
  const where = status === "all" ? {} : { status };
  const money = { _sum: { amount: true }, _count: { _all: true } } as const;

  const [paidByCurrency, paidBuyers, bumpByCurrency, byCurrency, buyers] =
    await Promise.all([
      prisma.order.groupBy({
        by: ["currency"],
        where: { status: "paid" },
        ...money,
      }),
      prisma.order.groupBy({ by: ["buyerId"], where: { status: "paid" } }),
      prisma.order.groupBy({
        by: ["currency"],
        where: { status: "paid", parentOrderId: { not: null } },
        ...money,
      }),
      prisma.order.groupBy({ by: ["currency"], where, ...money }),
      prisma.order.groupBy({ by: ["buyerId"], where }),
    ]);

  const sum = (rows: Grouped[], currency: string) =>
    rows.find((r) => r.currency === currency)?._sum.amount ?? 0;
  const count = (rows: Grouped[]) => rows.reduce((a, r) => a + r._count._all, 0);

  return {
    paid: {
      count: count(paidByCurrency),
      inr: sum(paidByCurrency, "INR"),
      usd: sum(paidByCurrency, "USD"),
      customers: paidBuyers.length,
    },
    bumps: {
      count: count(bumpByCurrency),
      inr: sum(bumpByCurrency, "INR"),
      usd: sum(bumpByCurrency, "USD"),
    },
    filtered: {
      count: count(byCurrency),
      inr: sum(byCurrency, "INR"),
      usd: sum(byCurrency, "USD"),
      people: buyers.length,
    },
  };
}

export function SalesTable({
  rows,
  total,
  nav,
  showStatus = false,
  empty = "No sales yet.",
}: {
  rows: SaleRow[];
  total: number;
  nav: TableNav;
  /** Only worth a column when the list can hold more than one status. */
  showStatus?: boolean;
  empty?: string;
}) {
  if (total === 0) return <Empty>{empty}</Empty>;
  return (
    <div>
      <Table>
        <thead>
          <tr>
            <Th nav={nav} col="date">
              Date &amp; time
            </Th>
            <Th nav={nav} col="product">
              Product
            </Th>
            <Th nav={nav} col="customer">
              Customer
            </Th>
            <Th right nav={nav} col="amount">
              Amount
            </Th>
            {showStatus && (
              <Th nav={nav} col="status">
                Status
              </Th>
            )}
            <Th>Payment</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => {
            const meta = orderStatusMeta(o.status);
            const source = orderSourceMeta(displaySource(o));
            // An unpaid order has no paidAt, so it dates from when they tried.
            const when = o.paidAt ?? o.createdAt;
            return (
              <tr key={o.id}>
                <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                  <div>{fmtDateTime(when)}</div>
                  <div className="text-xs">{fmtAge(when)}</div>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Everything about one order, for when a buyer writes in. */}
                    <Link
                      href={`/admin/sales/${o.id}`}
                      className="font-medium hover:underline"
                    >
                      {o.product?.name ?? "-"}
                    </Link>
                    {/* Direct, upsell, cross-sell or bump: which of them is
                        selling is invisible otherwise. */}
                    <Badge color={source.color}>{source.label}</Badge>
                  </div>
                  {o.parentOrderId && (
                    <div className="text-xs text-[var(--admin-muted)]">
                      added to {o.parentOrder?.product?.name ?? "another order"}
                    </div>
                  )}
                </Td>
                <Td>
                  <div>{o.buyer?.email ?? "-"}</div>
                  {(o.buyer?.name || o.buyer?.phone) && (
                    <div className="text-xs text-[var(--admin-muted)]">
                      {[o.buyer?.name, o.buyer?.phone].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </Td>
                <Td right className="whitespace-nowrap font-semibold">
                  {formatMoney(o.amount, o.currency as Currency)}
                </Td>
                {showStatus && (
                  <Td>
                    <Badge color={meta.color}>{meta.label}</Badge>
                  </Td>
                )}
                <Td className="text-xs text-[var(--admin-muted)]">
                  <div>{o.providerPaymentId || o.provider}</div>
                  {o.paymentMethod && <div>{o.paymentMethod}</div>}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <Pager nav={nav} total={total} noun="orders" />
    </div>
  );
}
