import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatOptionalMoney } from "@/lib/money";
import { fmtDateTime } from "@/lib/admin-format";
import { ORDER_SOURCES } from "@/lib/order-source";
import { productStatus } from "@/lib/product-status";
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

// Prefixed so it can't be mistaken for the Products screen in a browser tab.
export const metadata = { title: "Analytics · Products" };

const PRODUCT_SORTS: SortSpec = {
  created: "desc",
  name: "asc",
  inr: "desc",
  usd: "desc",
  status: "desc",
};

function productOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "name":
      return [{ name: dir }];
    case "inr":
      return [{ priceInr: dir }];
    case "usd":
      return [{ priceUsd: dir }];
    case "status":
      return [{ published: dir }];
    default:
      return [{ createdAt: dir }];
  }
}

export default async function ProductsReport({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const nav = tableNav({
    basePath: "/admin/analytics/products",
    searchParams: sp,
    sorts: PRODUCT_SORTS,
    defaultSort: "created",
  });

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      orderBy: productOrderBy(nav.params.sort, nav.params.dir),
      skip: nav.params.skip,
      take: nav.params.take,
      select: {
        id: true,
        name: true,
        slug: true,
        coverImageUrl: true,
        priceInr: true,
        priceUsd: true,
        published: true,
        archived: true,
        isBundle: true,
        createdAt: true,
      },
    }),
    prisma.product.count(),
  ]);

  // Paid sales for the products on this page, split by where each sale came
  // from. A bundle that only ever sells as an upsell and one people seek out
  // are the same number otherwise.
  //
  // A product sold *inside* a bundle is deliberately not counted here: the
  // bundle is the thing that sold, and mixing the two would make it impossible
  // to tell whether a product sells on its own.
  // Two queries rather than one: an order charged inside someone else's
  // payment is a bump whatever its source column says, which is what makes
  // orders placed before attribution existed count correctly.
  const ids = products.map((p) => p.id);
  const [sold, bumped] = await Promise.all([
    prisma.order.groupBy({
      by: ["productId", "source"],
      where: { status: "paid", parentOrderId: null, productId: { in: ids } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["productId"],
      where: {
        status: "paid",
        parentOrderId: { not: null },
        productId: { in: ids },
      },
      _count: { _all: true },
    }),
  ]);

  const bySource = new Map<string, number>();
  const totals = new Map<string, number>();
  const add = (productId: string, source: string, n: number) => {
    bySource.set(`${productId}:${source}`, (bySource.get(`${productId}:${source}`) ?? 0) + n);
    totals.set(productId, (totals.get(productId) ?? 0) + n);
  };
  for (const row of sold) add(row.productId, row.source, row._count._all);
  for (const row of bumped) add(row.productId, "order_bump", row._count._all);
  const count = (productId: string, source: string) =>
    bySource.get(`${productId}:${source}`) ?? 0;

  return (
    <div>
      <AnalyticsHeader
        title="Products"
        subtitle={`${total} product${total === 1 ? "" : "s"} - price, status, and paid sales split by where each sale came from`}
      />
      {total === 0 ? (
        <Empty>No products yet.</Empty>
      ) : (
        <div>
          <Table wide>
            <thead>
              <tr>
                <Th nav={nav} col="name">
                  Product
                </Th>
                <Th right nav={nav} col="inr">
                  Price (₹)
                </Th>
                <Th right nav={nav} col="usd">
                  Price ($)
                </Th>
                {ORDER_SOURCES.map((source) => (
                  <Th key={source.value} right>
                    {source.label}
                  </Th>
                ))}
                <Th right>All sales</Th>
                <Th nav={nav} col="status">
                  Status
                </Th>
                <Th nav={nav} col="created">
                  Created
                </Th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="flex items-center gap-3 hover:underline"
                    >
                      {p.coverImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.coverImageUrl}
                          alt=""
                          className="h-9 w-9 flex-shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <span className="h-9 w-9 flex-shrink-0 rounded-md bg-[#ff90e8]/20" />
                      )}
                      <span className="min-w-0 truncate">{p.name}</span>
                      {p.isBundle && <Badge color="purple">Bundle</Badge>}
                    </Link>
                  </Td>
                  <Td right className="whitespace-nowrap">
                    {formatOptionalMoney(p.priceInr, "INR")}
                  </Td>
                  <Td right className="whitespace-nowrap">
                    {formatOptionalMoney(p.priceUsd, "USD")}
                  </Td>
                  {ORDER_SOURCES.map((source) => {
                    const n = count(p.id, source.value);
                    return (
                      <Td
                        key={source.value}
                        right
                        className={n === 0 ? "text-[var(--admin-muted)]" : ""}
                      >
                        {n}
                      </Td>
                    );
                  })}
                  <Td right className="font-semibold">
                    {totals.get(p.id) ?? 0}
                  </Td>
                  <Td>
                    <Badge color={productStatus(p).color}>
                      {productStatus(p).label}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                    {fmtDateTime(p.createdAt)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pager nav={nav} total={total} noun="products" />
          <p className="mt-2 text-xs text-[var(--admin-muted)]">
            A product bought inside a bundle counts as a sale of the bundle, not
            of the product, so a product that only sells that way reads as zero
            here.
          </p>
        </div>
      )}
    </div>
  );
}
