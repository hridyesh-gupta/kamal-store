import { prisma } from "./prisma";
import { bundleIncludes } from "./bundle-contents";

// The pure helpers (applyPercent, withOffer) live in ./offers so that client
// components can use them: anything importing prisma cannot be bundled.

/**
 * Making an upsell / cross-sell discount real.
 *
 * The offer card advertises "−5%" and links to the offered product. Until now
 * that was the end of it: the product page it landed on knew nothing about the
 * offer and quoted full price, so the store was promising a discount its own
 * checkout refused to honour.
 *
 * The link now carries the offer's id, and every surface that quotes or
 * charges a price re-reads that row here. Only the id travels in the URL —
 * never the percentage — so the worst a hand-edited link can do is name a
 * different offer the seller really created, at whatever discount the seller
 * really set. `offerId` is validated against the product being bought, so an
 * offer for a cheap product cannot be pointed at an expensive one.
 */

export type ResolvedOffer = {
  id: string;
  /** "upsell" or "cross_sell": what the sale gets attributed to. */
  type: string;
  title: string;
  discountPercent: number;
};

/**
 * The discount an offer id genuinely grants on `offerProductId`, or null.
 *
 * Note this deliberately does not require proof the buyer came from the
 * trigger product's page — there is no such proof to be had, and the link is
 * the seller's own marketing. It only guarantees the offer exists, is live,
 * and is for this product.
 */
export async function resolveOfferDiscount(
  offerId: string | undefined | null,
  offerProductId: string
): Promise<ResolvedOffer | null> {
  const id = (offerId ?? "").trim();
  if (!id) return null;

  const row = await prisma.upsell.findUnique({
    where: { id },
    include: { offerProduct: { select: { published: true, isBundle: true } } },
  });
  if (!row || !row.active) return null;
  // Order bumps are priced by their own path inside the checkout form; letting
  // one be redeemed as a page discount would apply it twice.
  if (row.type !== "upsell" && row.type !== "cross_sell") return null;
  if (row.offerProductId !== offerProductId) return null;
  if (!row.offerProduct.published) return null;
  if (row.discountPercent <= 0) return null;
  // An upsell is honoured only while it is a bundle containing its trigger
  // product — the rule that decides whether its card shows at all — so an old
  // link to one that no longer qualifies stops discounting as well.
  if (
    row.type === "upsell" &&
    !(row.offerProduct.isBundle &&
      (await bundleIncludes(row.offerProductId, row.productId)))
  ) {
    return null;
  }

  return {
    id: row.id,
    type: row.type,
    title: row.title,
    // Clamped so a bad row can never produce a negative price.
    discountPercent: Math.min(100, Math.max(0, row.discountPercent)),
  };
}
