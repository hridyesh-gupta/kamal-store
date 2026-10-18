import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Star } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { fmtDateTime, fmtAge } from "@/lib/admin-format";
import { countryName } from "@/lib/countries";
import { orderStatusMeta } from "@/lib/order-status";
import { displaySource, orderSourceMeta } from "@/lib/order-source";
import { tableNav, type SearchParams } from "@/lib/table-params";
import type { Currency } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { PageHeader, StatCard, FormSection } from "@/components/admin/ui";
import { Table, Th, Td, Empty, Pager } from "@/components/admin/analytics/table";

export const metadata: Metadata = { title: "Customer" };

const dash = <span className="text-[var(--admin-muted)]">-</span>;

/**
 * One customer, everything they have done.
 *
 * The Customers table answers "who buys from me"; this answers "what happened
 * with this person", which is the question you have when they write in.
 */
export default async function CustomerDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const nav = tableNav({
    basePath: `/admin/customers/${id}`,
    searchParams: sp,
    sorts: { date: "desc" },
    defaultSort: "date",
  });

  const buyer = await prisma.buyer.findUnique({ where: { id } });
  if (!buyer) notFound();

  const [orders, orderCount, money, subscriber, downloads, reviews] =
    await Promise.all([
      prisma.order.findMany({
        where: { buyerId: id },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        skip: nav.params.skip,
        take: nav.params.take,
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          source: true,
          offerDiscountPercent: true,
          createdAt: true,
          paidAt: true,
          parentOrderId: true,
          product: { select: { name: true } },
        },
      }),
      prisma.order.count({ where: { buyerId: id } }),
      prisma.order.groupBy({
        by: ["currency"],
        where: { buyerId: id, status: "paid" },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.subscriber.findUnique({ where: { email: buyer.email } }),
      prisma.downloadEvent.count({
        where: { token: { order: { buyerId: id } } },
      }),
      prisma.review.findMany({
        where: { buyerId: id },
        orderBy: { createdAt: "desc" },
        include: { product: { select: { name: true } } },
      }),
    ]);

  const spent = (currency: string) =>
    money.find((m) => m.currency === currency)?._sum.amount ?? 0;
  const paidCount = money.reduce((a, m) => a + m._count._all, 0);
  const onList = Boolean(subscriber && !subscriber.unsubscribedAt);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={buyer.name || buyer.email}
        subtitle={`Customer since ${fmtDateTime(buyer.createdAt)}`}
        action={
          <Link
            href="/admin/customers"
            className="text-sm font-semibold text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
          >
            ← All customers
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Paid orders"
          value={paidCount.toLocaleString("en-IN")}
          sub={`${orderCount} in total, including unpaid`}
        />
        <StatCard label="Spent (₹)" value={formatMoney(spent("INR"), "INR")} />
        <StatCard label="Spent ($)" value={formatMoney(spent("USD"), "USD")} />
        <StatCard
          label="Downloads"
          value={downloads.toLocaleString("en-IN")}
          sub="files fetched and links opened"
        />
      </div>

      <FormSection id="details" title="Details" desc="What they gave at checkout.">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs uppercase tracking-wide text-[var(--admin-muted)]">
              Email
            </dt>
            <dd className="mt-0.5 break-words text-sm">
              <a
                href={`mailto:${buyer.email}`}
                className="font-semibold text-[#c026a0] hover:underline"
              >
                {buyer.email}
              </a>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs uppercase tracking-wide text-[var(--admin-muted)]">
              Phone
            </dt>
            <dd className="mt-0.5 text-sm text-[var(--admin-text)]">
              {buyer.phone ? (
                <a href={`tel:${buyer.phone}`} className="hover:underline">
                  {buyer.phone}
                </a>
              ) : (
                dash
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs uppercase tracking-wide text-[var(--admin-muted)]">
              Country
            </dt>
            <dd className="mt-0.5 text-sm text-[var(--admin-text)]">
              {countryName(buyer.country) || dash}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs uppercase tracking-wide text-[var(--admin-muted)]">
              Mailing list
            </dt>
            <dd className="mt-0.5 text-sm">
              {onList ? (
                <Badge color="green">Subscribed</Badge>
              ) : subscriber ? (
                <Badge color="white">Unsubscribed</Badge>
              ) : (
                dash
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs uppercase tracking-wide text-[var(--admin-muted)]">
              Recovery emails
            </dt>
            <dd className="mt-0.5 text-sm">
              {buyer.emailOptOut ? (
                <Badge color="yellow">Opted out</Badge>
              ) : (
                <span className="text-[var(--admin-text)]">Allowed</span>
              )}
            </dd>
          </div>
        </dl>
      </FormSection>

      <section>
        <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
          Orders
        </h2>
        {orderCount === 0 ? (
          <Empty>No orders yet.</Empty>
        ) : (
          <div>
            <Table>
              <thead>
                <tr>
                  <Th>Date &amp; time</Th>
                  <Th>Product</Th>
                  <Th>Source</Th>
                  <Th right>Amount</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const status = orderStatusMeta(o.status);
                  const source = orderSourceMeta(displaySource(o));
                  const when = o.paidAt ?? o.createdAt;
                  return (
                    <tr key={o.id}>
                      <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                        <div>{fmtDateTime(when)}</div>
                        <div className="text-xs">{fmtAge(when)}</div>
                      </Td>
                      <Td>
                        <Link
                          href={`/admin/sales/${o.id}`}
                          className="font-medium hover:underline"
                        >
                          {o.product?.name ?? "-"}
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <Badge color={source.color}>{source.label}</Badge>
                        {o.offerDiscountPercent > 0 && (
                          <span className="ml-2 text-xs text-[var(--admin-muted)]">
                            {o.offerDiscountPercent}% off
                          </span>
                        )}
                      </Td>
                      <Td right className="whitespace-nowrap font-semibold">
                        {formatMoney(o.amount, o.currency as Currency)}
                      </Td>
                      <Td>
                        <Badge color={status.color}>{status.label}</Badge>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pager nav={nav} total={orderCount} noun="orders" />
          </div>
        )}
      </section>

      {reviews.length > 0 && (
        <section>
          <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
            Reviews they left
          </h2>
          <ul className="flex flex-col gap-2">
            {reviews.map((r) => (
              <li
                key={r.id}
                className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--admin-text)]">
                  <span className="inline-flex items-center gap-1">
                    <Star
                      size={14}
                      className="fill-[var(--admin-text)] text-[var(--admin-text)]"
                      strokeWidth={0}
                    />
                    {r.rating}
                  </span>
                  <span>{r.product?.name ?? "Deleted product"}</span>
                  {!r.published && <Badge color="white">Hidden</Badge>}
                  <span className="text-xs font-normal text-[var(--admin-muted)]">
                    {fmtDateTime(r.createdAt)}
                  </span>
                </div>
                {r.comment && (
                  <p className="mt-1 text-sm text-[var(--admin-muted)]">
                    {r.comment}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
