import { resolveRating } from "@/lib/ratings";
import { withOffer } from "@/lib/offers";
import type { Currency } from "@/lib/constants";
import { ProductCard, type ProductCardData } from "./product-card";

/** An upsell or cross-sell row, with what its card needs from the offered product. */
export type OfferRow = {
  id: string;
  type: string;
  title: string;
  description: string;
  discountPercent: number;
  offerProduct: ProductCardData &
    Parameters<typeof resolveRating>[0] & {
      reviews: Parameters<typeof resolveRating>[1];
    };
};

/**
 * The offers around a product, as square product cards in two boxes: every
 * upsell together in the first, every cross-sell in the second. The product
 * page, the checkout and the purchase page all show them this way. Order bumps
 * are not cards; they are tick-boxes inside the checkout.
 *
 * Each box is a section of the page's bordered card, ruled off above.
 */
export function OfferGroups({
  offers,
  currency,
}: {
  offers: OfferRow[];
  currency: Currency;
}) {
  const upsells = offers.filter((o) => o.type === "upsell");
  const crossSells = offers.filter((o) => o.type === "cross_sell");
  return (
    <>
      {upsells.length > 0 && <OfferGroup offers={upsells} currency={currency} />}
      {crossSells.length > 0 && <OfferGroup offers={crossSells} currency={currency} />}
    </>
  );
}

function OfferGroup({ offers, currency }: { offers: OfferRow[]; currency: Currency }) {
  // A heading is the seller's own, per offer, and a blank one prints nothing.
  // Its line is still kept when another card in the box has a heading, so the
  // cards stay level with each other.
  const anyHeading = offers.some((o) => o.title.trim() !== "");

  return (
    // Columns follow the box's own width rather than the screen's: the same
    // box spans the whole product page and checkout, but only the content
    // column of the purchase page.
    <section className="@container border-t border-[var(--store-line)] px-5 py-5 sm:px-6 sm:py-6">
      <div className="grid grid-cols-1 gap-x-4 gap-y-6 @md:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-4">
        {offers.map((o) => (
          <div key={o.id} className="flex flex-col gap-2">
            {anyHeading && (
              <p className="min-h-4 text-xs leading-4 font-extrabold uppercase tracking-wide text-[var(--store-fg-soft)]">
                {o.title}
              </p>
            )}
            <ProductCard
              product={o.offerProduct}
              currency={currency}
              rating={resolveRating(o.offerProduct, o.offerProduct.reviews)}
              // Only the id travels, and only when there is a discount to
              // honour; the product page and checkout re-read the offer before
              // quoting or charging.
              href={withOffer(
                `/l/${o.offerProduct.slug}`,
                o.discountPercent > 0 ? o.id : null
              )}
              discountPercent={o.discountPercent}
              description={o.description}
              className="flex-1"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
