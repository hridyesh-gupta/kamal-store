import { prisma } from "./prisma";
import type { OrderBump } from "./offers";

// The database half of the offers feature. Kept out of ./offers so that file
// stays importable from client components: anything that reaches the Prisma
// client drags `node:module` into the browser bundle and fails the build.

/**
 * Active order bumps for a product's checkout. Unpublished offers are dropped
 * here rather than at render time, so the same query backs both the form and
 * the server-side re-validation in createCheckoutOrder — a bump the buyer can't
 * see is a bump they can't be charged for.
 */
export async function loadOrderBumps(productId: string): Promise<OrderBump[]> {
  const rows = await prisma.upsell.findMany({
    where: {
      productId,
      type: "order_bump",
      active: true,
      // An empty bundle would take payment for nothing, so it isn't offered.
      offerProduct: {
        published: true,
        OR: [{ isBundle: false }, { bundleItems: { some: {} } }],
      },
    },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: {
      offerProduct: {
        select: {
          id: true,
          slug: true,
          name: true,
          summary: true,
          coverImageUrl: true,
          accentColor: true,
          isBundle: true,
          priceInr: true,
          priceUsd: true,
          // Without these the pricing helpers see `payWhatYouWant: undefined`
          // and treat every PWYW product as fixed-price.
          payWhatYouWant: true,
          minPriceInr: true,
          minPriceUsd: true,
        },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    discountPercent: r.discountPercent,
    offerProduct: r.offerProduct,
  }));
}
