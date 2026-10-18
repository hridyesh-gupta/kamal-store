// Resolves the rating shown on the storefront. If a product has rating
// overrides enabled, the admin-set numbers win; otherwise we aggregate the
// published reviews.

export type RatingSummary = {
  average: number; // 0..5
  count: number;
};

type ProductRatingInput = {
  overrideRatings: boolean;
  overrideRatingAverage: number;
  overrideRatingCount: number;
};

export function resolveRating(
  product: ProductRatingInput,
  reviews: { rating: number; published: boolean }[]
): RatingSummary {
  if (product.overrideRatings) {
    return {
      // Stored unrounded, since buyer reviews are folded into it (see
      // submitReview). Rounded here to the tenth the real average uses.
      average: Math.round(product.overrideRatingAverage * 10) / 10,
      count: product.overrideRatingCount,
    };
  }
  const published = reviews.filter((r) => r.published);
  if (published.length === 0) return { average: 0, count: 0 };
  const sum = published.reduce((acc, r) => acc + r.rating, 0);
  return {
    average: Math.round((sum / published.length) * 10) / 10,
    count: published.length,
  };
}

/** Displayed sales count: override wins when set, else the real count. */
export function resolveSalesCount(
  overrideSalesCount: number | null,
  realCount: number
): number {
  return overrideSalesCount ?? realCount;
}
