"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { revalidatePath } from "next/cache";

// Storefront sections: named groupings the admin creates and orders. Products
// reference one optionally; the store landing page renders each as a heading.

function revalidateSectionViews() {
  revalidatePath("/admin/sections");
  revalidatePath("/admin/products");
  revalidatePath("/");
}

export async function createSection(formData: FormData) {
  await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  // New sections go to the end of the list.
  const last = await prisma.section.findFirst({
    orderBy: { position: "desc" },
    select: { position: true },
  });
  await prisma.section.create({
    data: { title, position: (last?.position ?? -1) + 1 },
  });
  revalidateSectionViews();
}

export async function renameSection(id: string, formData: FormData) {
  await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  await prisma.section.update({ where: { id }, data: { title } });
  revalidateSectionViews();
}

export async function deleteSection(id: string) {
  await requireAdmin();
  // Products keep existing; their sectionId is set null by the FK onDelete.
  await prisma.section.delete({ where: { id } });
  revalidateSectionViews();
}

/** Swap a section's position with its neighbour in the given direction. */
export async function moveSection(id: string, direction: "up" | "down") {
  await requireAdmin();
  const sections = await prisma.section.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, position: true },
  });
  const index = sections.findIndex((s) => s.id === id);
  if (index === -1) return;
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= sections.length) return;

  const a = sections[index];
  const b = sections[swapWith];
  // Positions may be equal/unset on legacy rows; normalise by swapping indices.
  await prisma.$transaction([
    prisma.section.update({ where: { id: a.id }, data: { position: swapWith } }),
    prisma.section.update({ where: { id: b.id }, data: { position: index } }),
  ]);
  revalidateSectionViews();
}
