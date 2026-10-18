import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { fmtDateTime } from "@/lib/admin-format";
import { ORDER_SOURCES, displaySource, orderSourceMeta } from "@/lib/order-source";
import type { Currency } from "@/lib/constants";
import {
  tableNav,
  type SearchParams,
  type SortDir,
  type SortSpec,
} from "@/lib/table-params";
import { Badge } from "@/components/ui/badge";
import {
  AnalyticsHeader,
  Table,
  Th,
  Td,
  Empty,
  Pager,
} from "@/components/admin/analytics/table";

export const metadata = { title: "Analytics · Revenue" };

const PAYMENT_SORTS: SortSpec = {
  date: "desc",
  product: "asc",
  customer: "asc",
  amount: "desc",
  source: "asc",
};

function paymentOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "product":
      return [{ product: { name: dir } }];
    case "customer":
      return [{ buyer: { email: dir } }];
    case "amount":
      return [{ amount: dir }];
    case "source":
      return [{ source: dir }];
    default:
      return [{ paidAt: dir }, { createdAt: dir }];
  }
}

export default async function RevenueReport({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const cur = typeof sp.cur === "string" ? sp.cur : undefined;
  const currency: Currency = cur?.toLowerCase() === "usd" ? "USD" : "INR";
  const nav = tableNav({
    basePath: "/admin/analytics/revenue",
    searchParams: sp,
    sorts: PAYMENT_SORTS,
    defaultSort: "date",
  });

  const where = { status: "paid", currency };
  const [orders, total, totals, byProduct, bySource, bumps, productSource, productBumps] =
    await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: paymentOrderBy(nav.params.sort, nav.params.dir),
      skip: nav.params.skip,
      take: nav.params.take,
      select: {
        id: true,
        amount: true,
        createdAt: true,
        paidAt: true,
        source: true,
        parentOrderId: true,
        offerDiscountPercent: true,
        product: { select: { name: true } },
        buyer: { select: { email: true } },
      },
    }),
    prisma.order.count({ where }),
    prisma.order.aggregate({ where, _sum: { amount: true } }),
    // The whole picture, not just this page: every paid order in this currency,
    // grouped by what was bought.
    prisma.order.groupBy({
      by: ["productId"],
      where,
      _sum: { amount: true },
      _count: { _all: true },
      orderBy: { _sum: { amount: "desc" } },
    }),
    // And the same money split by how the sale was made, which is the question
    // "are the offers earning their keep" in one table. Bumps are counted by
    // their parent link rather than their column, so orders placed before
    // attribution existed still land in the right row.
    prisma.order.groupBy({
      by: ["source"],
      where: { ...where, parentOrderId: null },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: { ...where, parentOrderId: { not: null } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    // The same money again, cut both ways at once, so each product can say how
    // much of its own revenue the offers brought in.
    prisma.order.groupBy({
      by: ["productId", "source"],
      where: { ...where, parentOrderId: null },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["productId"],
      where: { ...where, parentOrderId: { not: null } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  const sum = totals._sum.amount ?? 0;
  const names = await prisma.product.findMany({
    where: { id: { in: byProduct.map((r) => r.productId) } },
    select: { id: true, name: true },
  });
  const nameOf = (id: string) => names.find((p) => p.id === id)?.name ?? "-";
  const sourceRow = (value: string) =>
    value === "order_bump"
      ? { _sum: bumps._sum, _count: bumps._count }
      : bySource.find((r) => r.source === value);

  // product id + source -> what that combination sold and earned. A child order
  // is a bump whatever its own column says, which is what keeps sales made
  // before attribution existed in the right column.
  const cells = new Map<string, { sales: number; money: number }>();
  const put = (productId: string, source: string, sales: number, money: number) => {
    const key = `${productId}:${source}`;
    const at = cells.get(key) ?? { sales: 0, money: 0 };
    cells.set(key, { sales: at.sales + sales, money: at.money + money });
  };
  for (const r of productSource)
    put(r.productId, r.source, r._count._all, r._sum.amount ?? 0);
  for (const r of productBumps)
    put(r.productId, "order_bump", r._count._all, r._sum.amount ?? 0);
  const cell = (productId: string, source: string) =>
    cells.get(`${productId}:${source}`) ?? { sales: 0, money: 0 };

  return (
    <div>
      <AnalyticsHeader
        title={`Revenue (${formatMoney(sum, currency)})`}
        subtitle={`${currency} · ${total} payment${total === 1 ? "" : "s"} - where the money comes from, which products drive it, and every payment with its time`}
      />

      {total === 0 ? (
        <Empty>No {currency} revenue yet.</Empty>
      ) : (
        <div className="flex flex-col gap-6">
          <div>
            <h2 className="mb-2 text-sm font-bold text-[var(--admin-text)]">
              Revenue by source
            </h2>
            <Table>
              <thead>
                <tr>
                  <Th>How the sale was made</Th>
                  <Th right>Sales</Th>
                  <Th right>Revenue</Th>
                  <Th right>Share</Th>
                </tr>
              </thead>
              <tbody>
                {ORDER_SOURCES.map((source) => {
                  const row = sourceRow(source.value);
                  const money = row?._sum.amount ?? 0;
                  const share = sum > 0 ? Math.round((money / sum) * 100) : 0;
                  return (
                    <tr key={source.value}>
                      <Td>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge color={source.color}>{source.label}</Badge>
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--admin-muted)]">
                          {source.help}
                        </div>
                      </Td>
                      <Td right>{(row?._count._all ?? 0).toLocaleString("en-IN")}</Td>
                      <Td right className="font-semibold whitespace-nowrap">
                        {formatMoney(money, currency)}
                      </Td>
                      <Td right className="whitespace-nowrap text-[var(--admin-muted)]">
                        {share}%
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>

          <div>
            <h2 className="text-sm font-bold text-[var(--admin-text)]">
              Revenue by product
            </h2>
            <p className="mt-0.5 mb-2 text-xs text-[var(--admin-muted)]">
              Each source column is the number of sales, with the revenue it
              brought in beside it. The four add up to the totals on the right.
            </p>
            <Table wide>
              <thead>
                <tr>
                  <Th>Product</Th>
                  {ORDER_SOURCES.map((source) => (
                    <Th key={source.value} right>
                      {source.label}
                    </Th>
                  ))}
                  <Th right>All sales</Th>
                  <Th right>All revenue</Th>
                </tr>
              </thead>
              <tbody>
                {byProduct.map((row) => (
                  <tr key={row.productId}>
                    <Td>{nameOf(row.productId)}</Td>
                    {ORDER_SOURCES.map((source) => {
                      const at = cell(row.productId, source.value);
                      return (
                        <Td
                          key={source.value}
                          right
                          className={
                            at.sales === 0
                              ? "whitespace-nowrap text-[var(--admin-muted)]"
                              : "whitespace-nowrap"
                          }
                        >
                          {at.sales.toLocaleString("en-IN")}
                          {at.sales > 0 && (
                            <span className="ml-1 text-xs text-[var(--admin-muted)]">
                              ({formatMoney(at.money, currency)})
                            </span>
                          )}
                        </Td>
                      );
                    })}
                    <Td right className="font-semibold">
                      {row._count._all.toLocaleString("en-IN")}
                    </Td>
                    <Td right className="font-semibold whitespace-nowrap">
                      {formatMoney(row._sum.amount ?? 0, currency)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-bold text-[var(--admin-text)]">
              All payments
            </h2>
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
                  <Th nav={nav} col="source">
                    Source
                  </Th>
                  <Th right nav={nav} col="amount">
                    Amount
                  </Th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const source = orderSourceMeta(displaySource(o));
                  return (
                    <tr key={o.id}>
                      <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                        {fmtDateTime(o.paidAt ?? o.createdAt)}
                      </Td>
                      <Td>{o.product?.name ?? "-"}</Td>
                      <Td>{o.buyer?.email ?? "-"}</Td>
                      <Td className="whitespace-nowrap">
                        <Badge color={source.color}>{source.label}</Badge>
                        {o.offerDiscountPercent > 0 && (
                          <span className="ml-2 text-xs text-[var(--admin-muted)]">
                            {o.offerDiscountPercent}% off
                          </span>
                        )}
                      </Td>
                      <Td right className="font-semibold whitespace-nowrap">
                        {formatMoney(o.amount, currency)}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pager nav={nav} total={total} noun="payments" />
          </div>
        </div>
      )}
    </div>
  );
}
