import { startingPriceIn, type PriceableProduct } from "./money";
import type { Currency } from "./constants";

// Pure bundle helpers, importable from client components. The database half
// lives in ./bundle-contents, for the same reason ./offers and ./order-bumps
// are split: anything reaching Prisma cannot be bundled for the browser.

/**
 * What a bundle's products cost bought one at a time, in `currency` — the
 * figure Gumroad strikes a bundle's price through against, on its price tag
 * and on every product in its list.
 *
 * Each product counts at the least it can be bought for, which is its minimum
 * under pay-what-you-want. Null when the bundle is empty or any product in it
 * isn't sold in `currency`: a total that quietly skipped one, or added dollars
 * to rupees, would advertise a saving that isn't real.
 */
export function standalonePrice(
  products: PriceableProduct[],
  currency: Currency
): number | null {
  if (products.length === 0) return null;
  let total = 0;
  for (const product of products) {
    const price = startingPriceIn(product, currency);
    if (price === null) return null;
    total += price;
  }
  return total;
}
