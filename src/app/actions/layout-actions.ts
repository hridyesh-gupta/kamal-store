"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/**
 * One group as the Library editor sends it: a section (or the trailing
 * ungrouped bucket, `sectionId: null`) plus its products in display order.
 */
type LayoutGroup = { sectionId: string | null; productIds: string[] };

function parse(raw: string): LayoutGroup[] {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((g) => g && Array.isArray(g.productIds))
      .map((g) => ({
        sectionId: typeof g.sectionId === "string" ? g.sectionId : null,
        productIds: (g.productIds as unknown[]).filter(
          (x): x is string => typeof x === "string"
        ),
      }));
  } catch {
    return [];
  }
}

/**
 * Persist the storefront layout: the order of the sections, and the order of
 * the products inside each one. Moving a product to a different group also
 * reassigns its section, which is the same thing the product editor's Section
 * dropdown does.
 */
export async function saveStoreLayout(formData: FormData) {
  await requireAdmin();
  const groups = parse(String(formData.get("layout") ?? "[]"));
  if (groups.length === 0) redirect("/admin/library?saved=0");

  const writes = [];
  let sectionPosition = 0;
  for (const g of groups) {
    if (g.sectionId) {
      writes.push(
        prisma.section.update({
          where: { id: g.sectionId },
          data: { position: sectionPosition++ },
        })
      );
    }
    g.productIds.forEach((productId, index) => {
      writes.push(
        prisma.product.update({
          where: { id: productId },
          data: { sectionId: g.sectionId, position: index },
        })
      );
    });
  }

  await prisma.$transaction(writes);

  revalidatePath("/");
  revalidatePath("/admin/library");
  revalidatePath("/admin/sections");
  redirect("/admin/library?saved=1");
}
