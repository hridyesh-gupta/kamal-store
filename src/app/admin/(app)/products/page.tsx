import { prisma } from "@/lib/prisma";
import { formatAdminPrices } from "@/lib/money";
import {
  tableNav,
  type SearchParams,
  type SortDir,
  type SortSpec,
} from "@/lib/table-params";
import { LinkButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";
import { productStatus } from "@/lib/product-status";
import { PageHeader, EmptyState, Row } from "@/components/admin/ui";
import { Pager } from "@/components/admin/analytics/table";
import {
  ProductTabNav,
  parseProductTab,
  productTabLabel,
} from "@/components/admin/products/tab-nav";
import { togglePublish, setArchived } from "@/app/actions/product-actions";

// The open tab goes in the title too, so two Products tabs can be told apart.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const tab = parseProductTab(
    Array.isArray(sp.tab) ? sp.tab[0] : sp.tab
  );
  return { title: `Products · ${productTabLabel(tab)}` };
}

const PRODUCT_SORTS: SortSpec = { created: "desc", name: "asc", status: "desc" };

function productOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "name":
      return [{ name: dir }];
    case "status":
      return [{ published: dir }];
    default:
      return [{ createdAt: dir }];
  }
}

export default async function AdminProducts({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const tab = parseProductTab(Array.isArray(sp.tab) ? sp.tab[0] : sp.tab);
  const hidden = tab === "hidden";

  const nav = tableNav({
    basePath: "/admin/products",
    searchParams: sp,
    sorts: PRODUCT_SORTS,
    defaultSort: "created",
  });

  // Both counts every time: the tab pills show them, and the Hidden pill is
  // only useful if it is accurate while you are standing in Active.
  const [products, total, activeCount, hiddenCount] = await Promise.all([
    prisma.product.findMany({
      where: { archived: hidden },
      orderBy: productOrderBy(nav.params.sort, nav.params.dir),
      skip: nav.params.skip,
      take: nav.params.take,
      include: {
        _count: { select: { orders: true, reviews: true, bundleItems: true } },
      },
    }),
    prisma.product.count({ where: { archived: hidden } }),
    prisma.product.count({ where: { archived: false } }),
    prisma.product.count({ where: { archived: true } }),
  ]);

  const anyProducts = activeCount + hiddenCount > 0;

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle={
          hidden
            ? `${hiddenCount} hidden product${hiddenCount === 1 ? "" : "s"}. They keep their sales history and stay off the store.`
            : `${activeCount} product${activeCount === 1 ? "" : "s"} in your store.`
        }
        action={
          <div className="flex flex-wrap gap-2">
            <LinkButton href="/admin/products/new?type=bundle" variant="outline">
              + New bundle
            </LinkButton>
            <LinkButton href="/admin/products/new">+ New product</LinkButton>
          </div>
        }
      />

      {anyProducts && (
        <ProductTabNav
          current={tab}
          activeCount={activeCount}
          hiddenCount={hiddenCount}
        />
      )}

      {total === 0 ? (
        <EmptyState>
          {hidden
            ? "Nothing hidden. Use Hide on a product to move it here instead of deleting it."
            : "No products yet. Create your first one."}
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {products.map((p) => (
              <Row key={p.id}>
                <div
                  className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-xl"
                  style={{ backgroundColor: p.accentColor }}
                >
                  {p.coverImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.coverImageUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold text-[var(--admin-text)]">
                      {p.name}
                    </span>
                    {p.isBundle && <Badge color="purple">Bundle</Badge>}
                    <Badge color={productStatus(p).color}>
                      {productStatus(p).label}
                    </Badge>
                  </div>
                  <div className="truncate text-xs text-[var(--admin-muted)]">
                    /l/{p.slug} · {formatAdminPrices(p)} ·{" "}
                    {p.isBundle &&
                      `${p._count.bundleItems} product${p._count.bundleItems === 1 ? "" : "s"} · `}
                    {p._count.orders} sales · {p._count.reviews} reviews
                  </div>
                </div>

                {/* Hidden products are off sale by definition, so the only move
                    that makes sense there is bringing one back. */}
                {p.archived ? (
                  <form action={setArchived.bind(null, p.id, false)}>
                    <SubmitButton
                      variant="outline"
                      size="sm"
                      pendingLabel="Unhiding…"
                    >
                      Unhide
                    </SubmitButton>
                  </form>
                ) : (
                  <>
                    <form action={togglePublish.bind(null, p.id, !p.published)}>
                      <SubmitButton
                        variant="outline"
                        size="sm"
                        pendingLabel={p.published ? "Unpublishing…" : "Publishing…"}
                      >
                        {p.published ? "Unpublish" : "Publish"}
                      </SubmitButton>
                    </form>

                    <form action={setArchived.bind(null, p.id, true)}>
                      <SubmitButton
                        variant="outline"
                        size="sm"
                        pendingLabel="Hiding…"
                      >
                        Hide
                      </SubmitButton>
                    </form>
                  </>
                )}

                <LinkButton href={`/admin/products/${p.id}`} size="sm">
                  Edit
                </LinkButton>
              </Row>
            ))}
          </div>
          <Pager nav={nav} total={total} noun="products" />
        </>
      )}
    </div>
  );
}
