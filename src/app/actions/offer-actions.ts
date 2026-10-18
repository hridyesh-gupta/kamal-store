"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { OFFER_TYPES } from "@/lib/offers";
import { bundleIncludes } from "@/lib/bundle-contents";
import type { UpsellType } from "@/lib/constants";

// Offers (Upsell rows): upsell (bundle) and cross-sell cards, shown on the
// product page, checkout and/or purchase page as each offer says, and the
// order bumps in checkout.

/** Every outcome reports back to the Checkout screen's offers panel. */
function back(params: Record<string, string>): never {
  const q = new URLSearchParams(params).toString();
  redirect(`/admin/checkout?${q}#offers`);
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

async function revalidateOfferViews(triggerProductId: string) {
  revalidatePath("/admin/checkout");
  const product = await prisma.product.findUnique({
    where: { id: triggerProductId },
    select: { slug: true },
  });
  if (product) {
    // Offer cards live on the trigger product's page and checkout, and the
    // bumps on its checkout.
    revalidatePath(`/l/${product.slug}`);
    revalidatePath(`/checkout/${product.slug}`);
  }
}

function readForm(fd: FormData):
  | { ok: true; data: {
      productId: string;
      offerProductId: string;
      type: UpsellType;
      title: string;
      description: string;
      discountPercent: number;
      active: boolean;
      onProductPage: boolean;
      onCheckoutPage: boolean;
      onPurchasePage: boolean;
    } }
  | { ok: false; error: string } {
  const productId = str(fd, "productId");
  const offerProductId = str(fd, "offerProductId");
  if (!productId || !offerProductId) return { ok: false, error: "products_required" };
  // Offering a product on its own page is a loop, and as an order bump it would
  // charge the buyer for the same thing twice in one payment.
  if (productId === offerProductId) return { ok: false, error: "same_product" };

  const raw = str(fd, "type");
  const type = (OFFER_TYPES.find((t) => t.value === raw)?.value ??
    "upsell") as UpsellType;

  const discountPercent = Math.round(Number(str(fd, "discountPercent")) || 0);
  if (discountPercent < 0 || discountPercent > 100)
    return { ok: false, error: "percent_range" };

  // Where an upsell or cross-sell shows. An order bump only ever appears in
  // checkout, so its placement flags are stored off rather than left meaning
  // nothing.
  const placeable = type !== "order_bump";
  const onProductPage = placeable && fd.get("onProductPage") != null;
  const onCheckoutPage = placeable && fd.get("onCheckoutPage") != null;
  const onPurchasePage = placeable && fd.get("onPurchasePage") != null;
  if (placeable && !onProductPage && !onCheckoutPage && !onPurchasePage) {
    return { ok: false, error: "placement_required" };
  }

  return {
    ok: true,
    data: {
      productId,
      offerProductId,
      type,
      title: str(fd, "title").slice(0, 120),
      description: str(fd, "description").slice(0, 300),
      discountPercent,
      active: fd.get("active") != null,
      onProductPage,
      onCheckoutPage,
      onPurchasePage,
    },
  };
}

/**
 * Why an offer can't be an upsell, or null when it can. An upsell offers a
 * bundle that includes the product being bought — the same thing and more.
 * Anything else is a cross-sell, which belongs after the purchase.
 */
async function upsellProblem(
  productId: string,
  offerProductId: string
): Promise<string | null> {
  const offer = await prisma.product.findUnique({
    where: { id: offerProductId },
    select: { isBundle: true },
  });
  if (!offer?.isBundle) return "upsell_not_bundle";
  if (!(await bundleIncludes(offerProductId, productId))) {
    return "upsell_missing_product";
  }
  return null;
}

export async function createOffer(formData: FormData) {
  await requireAdmin();
  const parsed = readForm(formData);
  if (!parsed.ok) back({ o: parsed.error });

  const [trigger, offer] = await Promise.all([
    prisma.product.findUnique({ where: { id: parsed.data.productId } }),
    prisma.product.findUnique({ where: { id: parsed.data.offerProductId } }),
  ]);
  if (!trigger || !offer) back({ o: "products_required" });
  if (parsed.data.type === "upsell") {
    const problem = await upsellProblem(
      parsed.data.productId,
      parsed.data.offerProductId
    );
    if (problem) back({ o: problem });
  }

  // New offers go to the end of the trigger product's list.
  const last = await prisma.upsell.findFirst({
    where: { productId: parsed.data.productId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  await prisma.upsell.create({
    data: { ...parsed.data, position: (last?.position ?? -1) + 1 },
  });

  await revalidateOfferViews(parsed.data.productId);
  back({ o: "created" });
}

export async function updateOffer(id: string, formData: FormData) {
  await requireAdmin();
  const parsed = readForm(formData);
  if (!parsed.ok) back({ o: parsed.error });

  const existing = await prisma.upsell.findUnique({ where: { id } });
  if (!existing) back({ o: "missing" });
  if (parsed.data.type === "upsell") {
    const problem = await upsellProblem(
      parsed.data.productId,
      parsed.data.offerProductId
    );
    if (problem) back({ o: problem });
  }

  await prisma.upsell.update({ where: { id }, data: parsed.data });

  await revalidateOfferViews(parsed.data.productId);
  // Moving an offer between trigger products leaves the old page stale.
  if (existing.productId !== parsed.data.productId) {
    await revalidateOfferViews(existing.productId);
  }
  back({ o: "saved" });
}

export async function toggleOffer(id: string, active: boolean) {
  await requireAdmin();
  const offer = await prisma.upsell.update({ where: { id }, data: { active } });
  await revalidateOfferViews(offer.productId);
}

export async function deleteOffer(id: string) {
  await requireAdmin();
  const offer = await prisma.upsell.delete({ where: { id } });
  await revalidateOfferViews(offer.productId);
  back({ o: "deleted" });
}

/**
 * Swap an offer with its neighbour within the same trigger product. Position
 * decides the order of the cards in the sidebar and of the bumps at checkout.
 */
export async function moveOffer(id: string, direction: "up" | "down") {
  await requireAdmin();
  const offer = await prisma.upsell.findUnique({ where: { id } });
  if (!offer) return;

  const siblings = await prisma.upsell.findMany({
    where: { productId: offer.productId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const index = siblings.findIndex((s) => s.id === id);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || swapWith < 0 || swapWith >= siblings.length) return;

  // Positions can be equal on rows created before ordering mattered; writing
  // both indices normalises the list as a side effect of the swap.
  await prisma.$transaction([
    prisma.upsell.update({
      where: { id: siblings[index].id },
      data: { position: swapWith },
    }),
    prisma.upsell.update({
      where: { id: siblings[swapWith].id },
      data: { position: index },
    }),
  ]);
  await revalidateOfferViews(offer.productId);
}
