import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { bundleOptions } from "@/lib/bundle-contents";
import { ProductForm, productNav } from "@/components/admin/product-form";
import { SectionLayout } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { createProduct } from "@/app/actions/product-actions";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  return {
    title: type === "bundle" ? "Products · New bundle" : "Products · New product",
  };
}

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  const kind = type === "bundle" ? "bundle" : "product";
  const [sections, options] = await Promise.all([
    prisma.section.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true },
    }),
    kind === "bundle" ? bundleOptions() : Promise.resolve([]),
  ]);
  return (
    <div>
      <div className="mb-6">
        <Link href="/admin/products" className="text-sm text-[var(--admin-muted)] hover:underline">
          ← Products
        </Link>
        <h1 className="mt-1 text-2xl font-bold">
          {kind === "bundle" ? "New bundle" : "New product"}
        </h1>
      </div>
      <SectionLayout nav={<SectionNav items={productNav(kind)} />}>
        <ProductForm
          action={createProduct}
          kind={kind}
          sections={sections}
          bundleOptions={options}
          submitLabel={kind === "bundle" ? "Create bundle" : "Create product"}
          pendingLabel="Creating…"
        />
      </SectionLayout>
    </div>
  );
}
