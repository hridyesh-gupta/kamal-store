import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { fmtDateTime } from "@/lib/admin-format";
import { countryName } from "@/lib/countries";
import type { SortDir, SortSpec, TableNav } from "@/lib/table-params";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Empty, Pager } from "@/components/admin/analytics/table";

export type CustomerRow = {
  id: string;
  email: string;
  name: string;
  phone: string;
  country: string;
  createdAt: Date;
  count: number;
  inr: number;
  usd: number;
  subscribed: boolean;
};

/** The columns Customers can be ordered by, each with its opening direction. */
export const CUSTOMER_SORTS: SortSpec = {
  joined: "desc",
  name: "asc",
  email: "asc",
  country: "asc",
  orders: "desc",
};

function customersOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "name":
      return [{ name: dir }];
    case "email":
      return [{ email: dir }];
    case "country":
      return [{ country: dir }];
    case "orders":
      // Every order, paid or not: the database can only count the relation.
      return [{ orders: { _count: dir } }];
    default:
      return [{ createdAt: dir }];
  }
}

/**
 * One page of everyone who has checked out, with what they bought and whether
 * they're on the mailing list. Shared by Customers and Analytics → Customers.
 */
export async function getCustomersPage(
  nav: TableNav
): Promise<{ rows: CustomerRow[]; total: number }> {
  const [buyers, total] = await Promise.all([
    prisma.buyer.findMany({
      orderBy: customersOrderBy(nav.params.sort, nav.params.dir),
      skip: nav.params.skip,
      take: nav.params.take,
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        country: true,
        createdAt: true,
        orders: {
          where: { status: "paid" },
          select: { amount: true, currency: true },
        },
      },
    }),
    prisma.buyer.count(),
  ]);

  // Only the addresses on this page are looked up, rather than the whole
  // mailing list.
  const subscribers = await prisma.subscriber.findMany({
    where: {
      unsubscribedAt: null,
      email: { in: buyers.map((b) => b.email) },
    },
    select: { email: true },
  });
  const onList = new Set(subscribers.map((s) => s.email));

  const rows = buyers.map((b) => {
    const sum = (c: string) =>
      b.orders.filter((o) => o.currency === c).reduce((a, o) => a + o.amount, 0);
    return {
      id: b.id,
      email: b.email,
      name: b.name,
      phone: b.phone,
      country: b.country,
      createdAt: b.createdAt,
      count: b.orders.length,
      inr: sum("INR"),
      usd: sum("USD"),
      subscribed: onList.has(b.email),
    };
  });
  return { rows, total };
}

export type CustomersSummary = {
  total: number;
  repeat: number;
  subscribed: number;
  withPhone: number;
};

/** The cards above the table, counted across every customer, not just this page. */
export async function customersSummary(): Promise<CustomersSummary> {
  const [total, repeatBuyers, withPhone, listed] = await Promise.all([
    prisma.buyer.count(),
    prisma.order.groupBy({
      by: ["buyerId"],
      where: { status: "paid" },
      _count: { _all: true },
      having: { buyerId: { _count: { gt: 1 } } },
    }),
    prisma.buyer.count({ where: { phone: { not: "" } } }),
    prisma.subscriber.findMany({
      where: { unsubscribedAt: null },
      select: { email: true },
    }),
  ]);

  const subscribed = await prisma.buyer.count({
    where: { email: { in: listed.map((s) => s.email) } },
  });

  return { total, repeat: repeatBuyers.length, subscribed, withPhone };
}

export function CustomersTable({
  rows,
  total,
  nav,
}: {
  rows: CustomerRow[];
  total: number;
  nav: TableNav;
}) {
  if (total === 0) return <Empty>No customers yet.</Empty>;
  return (
    <div>
      <Table>
        <thead>
          <tr>
            <Th nav={nav} col="joined">
              Joined
            </Th>
            <Th nav={nav} col="name">
              Name
            </Th>
            <Th nav={nav} col="email">
              Email
            </Th>
            <Th>Phone</Th>
            <Th nav={nav} col="country">
              Country
            </Th>
            <Th right nav={nav} col="orders">
              Orders
            </Th>
            <Th right>Spent (₹)</Th>
            <Th right>Spent ($)</Th>
            <Th>Mailing list</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                {fmtDateTime(b.createdAt)}
              </Td>
              <Td>
                {/* Everything this person has bought, downloaded and said. */}
                <Link
                  href={`/admin/customers/${b.id}`}
                  className="font-medium hover:underline"
                >
                  {b.name || "-"}
                </Link>
              </Td>
              <Td>
                <Link
                  href={`/admin/customers/${b.id}`}
                  className="hover:underline"
                >
                  {b.email}
                </Link>
              </Td>
              <Td className="whitespace-nowrap">
                {b.phone ? (
                  <a href={`tel:${b.phone}`} className="hover:underline">
                    {b.phone}
                  </a>
                ) : (
                  <span className="text-[var(--admin-muted)]">-</span>
                )}
              </Td>
              <Td className="whitespace-nowrap">
                {countryName(b.country) || (
                  <span className="text-[var(--admin-muted)]">-</span>
                )}
              </Td>
              <Td right>{b.count}</Td>
              <Td right className="whitespace-nowrap">
                {b.inr ? formatMoney(b.inr, "INR") : "-"}
              </Td>
              <Td right className="whitespace-nowrap">
                {b.usd ? formatMoney(b.usd, "USD") : "-"}
              </Td>
              <Td>
                {b.subscribed ? (
                  <Badge color="green">Subscribed</Badge>
                ) : (
                  <span className="text-[var(--admin-muted)]">-</span>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager nav={nav} total={total} noun="customers" />
    </div>
  );
}
