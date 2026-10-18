import Link from "next/link";
import { ExternalLink, CircleCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/admin/ui";
import {
  StoreLayoutEditor,
  type LayoutGroup,
} from "@/components/admin/store-layout-editor";
import { saveStoreLayout } from "@/app/actions/layout-actions";

export const metadata = { title: "Library" };

export default async function AdminLibrary({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams;
  const [sections, products] = await Promise.all([
    prisma.section.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true },
    }),
    prisma.product.findMany({
      // Same ordering the storefront uses, so this is a faithful preview.
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        coverImageUrl: true,
        accentColor: true,
        published: true,
        archived: true,
        sectionId: true,
      },
    }),
  ]);

  const toItem = (p: (typeof products)[number]) => ({
    id: p.id,
    name: p.name,
    image: p.coverImageUrl,
    accentColor: p.accentColor,
    published: p.published,
    archived: p.archived,
  });

  const known = new Set(sections.map((s) => s.id));
  const groups: LayoutGroup[] = [
    ...sections.map((s) => ({
      sectionId: s.id,
      title: s.title,
      products: products.filter((p) => p.sectionId === s.id).map(toItem),
    })),
    {
      sectionId: null,
      title: "Ungrouped",
      products: products
        .filter((p) => !p.sectionId || !known.has(p.sectionId))
        .map(toItem),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Library"
        subtitle="A shrunk-down map of your storefront. Drag a product to move it within its section or into another one, and drag a section by its handle to reorder the sections. Ungrouped always renders last."
        action={
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-border)] px-4 py-2 text-sm font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
          >
            View store <ExternalLink size={14} />
          </Link>
        }
      />

      {saved === "1" && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl bg-[#1f9d55]/15 px-4 py-3 text-sm font-semibold text-[#1f9d55]">
          <CircleCheck size={16} /> Layout saved, your store is in this order
          now.
        </div>
      )}

      <div className="pb-24">
        <StoreLayoutEditor action={saveStoreLayout} initial={groups} />
      </div>
    </div>
  );
}
