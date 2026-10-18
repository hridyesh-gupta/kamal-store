import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { bundleOptions } from "@/lib/bundle-contents";
import { ProductForm, productNav } from "@/components/admin/product-form";
import { AdminReviews } from "@/components/admin/admin-reviews";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SectionLayout } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { SubmitButton } from "@/components/admin/submit-button";
import {
  updateProduct,
  deleteProduct,
  setArchived,
} from "@/app/actions/product-actions";

// The module first, so it survives the browser cutting a long tab title short.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    select: { name: true },
  });
  return { title: product ? `Products · ${product.name}` : "Products" };
}

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    saved?: string;
    imported?: string;
    empty?: string;
  }>;
}) {
  const { id } = await params;
  const { saved, imported, empty } = await searchParams;
  const [product, sections] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: {
        reviews: { orderBy: [{ featured: "desc" }, { createdAt: "desc" }] },
        images: { orderBy: { position: "asc" } },
        files: { orderBy: { position: "asc" } },
        bundleItems: {
          orderBy: { position: "asc" },
          select: { productId: true },
        },
        // orders drives the delete warning: it names what would be lost.
        _count: { select: { inBundles: true, orders: true } },
      },
    }),
    prisma.section.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true },
    }),
  ]);
  if (!product) notFound();

  const kind = product.isBundle ? "bundle" : "product";
  const options = product.isBundle ? await bundleOptions() : [];
  // Reviews and the danger zone are their own forms below the editor, so they
  // get their own rail entries.
  const nav = [
    ...productNav(kind),
    { id: "reviews", label: "Reviews" },
    { id: "danger", label: "Delete" },
  ];
  // Deleting a product also takes it out of every bundle it is in, and away
  // from everyone who bought one of those bundles.
  const inBundles = product._count.inBundles;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Link
            href="/admin/products"
            className="text-sm font-medium text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
          >
            ← Products
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[var(--admin-text)]">{product.name}</h1>
          <Link
            href={`/l/${product.slug}`}
            target="_blank"
            className="text-sm font-semibold text-[#c026a0] hover:underline"
          >
            View live ↗
          </Link>
        </div>
        {saved && (
          <span className="rounded-full bg-[#1f9d55]/15 px-3 py-1 text-sm font-semibold text-[#1f9d55]">
            Saved ✓
          </span>
        )}
      </div>

      {empty && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-[#ffc900] bg-[#ffc900]/10 p-3 text-sm text-[var(--admin-text)]">
          <CircleAlert size={16} className="mt-0.5 flex-shrink-0 text-[#8a6d00]" />
          <span>
            Saved as a draft. A bundle can only be published once it contains
            at least one product.
          </span>
        </div>
      )}

      <SectionLayout nav={<SectionNav items={nav} />}>
        <ProductForm
          action={updateProduct.bind(null, id)}
          product={product}
          kind={kind}
          sections={sections}
          galleryImages={product.images.map((img) => img.url)}
          files={product.files.map((f) => ({
            name: f.name,
            url: f.url,
            size: f.sizeBytes,
          }))}
          bundleOptions={options}
          bundleItemIds={product.bundleItems.map((item) => item.productId)}
          submitLabel="Save changes"
          pendingLabel="Saving…"
        />

        <div className="mt-5">
          <AdminReviews
            productId={id}
            reviews={product.reviews}
            imported={imported}
          />
        </div>

        {/* A div, not a form: Hide and Delete each need their own, and forms
            cannot nest. */}
        <div
          id="danger"
          className="mt-5 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5"
        >
          <h2 className="text-base font-bold text-[#dc341e]">Danger zone</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--admin-muted)]">
            Hiding takes the {kind} off the store and out of your active list
            while keeping everything it has — orders, sales history and
            reviews all stay, and you can bring it back at any time. Deleting is
            permanent: it removes the {kind} together with its reviews and its
            order/sales records, and cannot be undone.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <form action={setArchived.bind(null, id, !product.archived)}>
              <SubmitButton
                variant="outline"
                pendingLabel={product.archived ? "Unhiding…" : "Hiding…"}
              >
                {product.archived ? `Unhide ${kind}` : `Hide ${kind}`}
              </SubmitButton>
            </form>

            <form action={deleteProduct.bind(null, id)}>
              <ConfirmButton
                message={
                  product._count.orders > 0
                    ? `Delete "${product.name}"? Its ${product._count.orders} order${product._count.orders === 1 ? "" : "s"} and their sales history are deleted with it. Hide it instead to keep all of that. This cannot be undone.`
                    : inBundles > 0
                      ? `Delete "${product.name}"? It is in ${inBundles} bundle${inBundles === 1 ? "" : "s"}, and everyone who bought ${inBundles === 1 ? "that bundle" : "those bundles"} loses it too. This cannot be undone.`
                      : `Delete "${product.name}"? This cannot be undone.`
                }
                pendingLabel="Deleting…"
                className="cursor-pointer rounded-xl border border-[#dc341e] px-4 py-2 text-sm font-semibold text-[#dc341e] hover:bg-[#dc341e]/10"
              >
                Delete {kind}
              </ConfirmButton>
            </form>
          </div>
        </div>
      </SectionLayout>
    </div>
  );
}
