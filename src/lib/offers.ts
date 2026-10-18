import { startingPriceIn } from "./money";
import type { Currency, UpsellType } from "./constants";

// Offers are Upsell rows read three different ways, depending on `type`:
//
//   upsell      -> a card for a bundle that includes the trigger product
//   cross_sell  -> a card for a related product
//   order_bump  -> a tick-box add-on inside the checkout form
//
// Upsell and cross-sell cards go on the trigger product's page, its checkout,
// the purchase page once it is paid for, or any mix, per the offer's
// onProductPage / onCheckoutPage / onPurchasePage.
//
// The trigger product is `productId`; the thing being sold is `offerProduct`.
// Everything here is about the second kind, because the checkout has to price
// and re-validate a bump server-side before charging for it.

export const OFFER_TYPES: { value: UpsellType; label: string; hint: string }[] = [
  {
    value: "upsell",
    label: "Upsell",
    hint: "A bundle that includes the trigger product.",
  },
  {
    value: "cross_sell",
    label: "Cross-sell",
    hint: "A related product.",
  },
  {
    value: "order_bump",
    label: "Order bump",
    hint: "A tick-box add-on inside the checkout form, charged in the same payment.",
  },
];

export function offerTypeLabel(type: string): string {
  return OFFER_TYPES.find((t) => t.value === type)?.label ?? type;
}

/**
 * What a bump costs after its incentive discount, in minor units — or null
 * when the offered product carries no price in `currency`.
 *
 * A bump is a tick-box with one number next to it, so a pay-what-you-want
 * product is quoted at its floor — the least it can be bought for. It used to
 * be quoted at the raw price box, which meant a product sold *only* through a
 * minimum (blank price, ₹1999 floor) looked unpriced and was dropped from the
 * checkout entirely. Buying it from its own page still honours PWYW properly.
 *
 * Unlike a standalone purchase, a bump cannot fall back to the other currency:
 * it rides on the parent order's single payment, so there is only one currency
 * available to it. Callers drop the bumps that come back null rather than
 * charging a dollar figure as rupees.
 */
export function bumpPrice(
  offerProduct: OfferProductPricing,
  discountPercent: number,
  currency: Currency
): number | null {
  const base = startingPriceIn(offerProduct, currency);
  if (base === null) return null;
  if (discountPercent <= 0) return base;
  return Math.max(0, Math.round(base * (1 - discountPercent / 100)));
}

/**
 * The pricing shape every offer surface needs. The pay-what-you-want fields
 * are part of it deliberately: leaving them out is what let `resolvePrice`
 * silently treat a PWYW product as fixed-price and quote it at zero.
 */
export type OfferProductPricing = {
  priceInr: number | null;
  priceUsd: number | null;
  payWhatYouWant: boolean;
  minPriceInr: number;
  minPriceUsd: number;
};

export type OrderBump = {
  id: string;
  title: string;
  description: string;
  discountPercent: number;
  offerProduct: {
    id: string;
    slug: string;
    name: string;
    summary: string;
    coverImageUrl: string;
    accentColor: string;
    isBundle: boolean;
  } & OfferProductPricing;
};

// Defined next to the price maths it is part of; re-exported so existing
// imports from ./offers keep working.
export { applyPercent } from "./money";

/**
 * Appends an offer id to a URL's query string when there is one to carry.
 *
 * Only the id travels, never the percentage: every surface re-reads the offer
 * row server-side, so a hand-edited link can at worst name a different offer
 * the seller really created.
 */
export function withOffer(href: string, offerId?: string | null): string {
  if (!offerId) return href;
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}offer=${encodeURIComponent(offerId)}`;
}
