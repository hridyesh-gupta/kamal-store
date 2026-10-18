import { StarRating } from "@/components/ui/star-rating";
import { DEFAULT_REVIEWER_AVATAR } from "@/lib/constants";
import { WithTooltip } from "./with-tooltip";
import type { RatingSummary } from "@/lib/ratings";

export type PanelReview = {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  avatarUrl: string;
  verified: boolean;
};

export type CreatorSummary = {
  rating: string;
  reviewCount: number;
  productCount: number;
  storeUrl: string;
};

/**
 * Builds the 5→1 star distribution.
 *
 * When the admin has overridden the headline rating, the real reviews no
 * longer add up to it, and a histogram whose bars contradict the average shown
 * above them is worse than none. So the distribution is shaped from the
 * override instead: the stated average, spread across the two star buckets it
 * sits between, which is the honest reading of "4.8 out of N".
 */
function distribution(reviews: PanelReview[], rating: RatingSummary): number[] {
  const counts = [0, 0, 0, 0, 0]; // index 0 = 1 star … index 4 = 5 stars
  const real = reviews.length;

  if (real > 0 && real === rating.count) {
    for (const r of reviews) {
      const bucket = Math.min(5, Math.max(1, Math.round(r.rating)));
      counts[bucket - 1] += 1;
    }
    return counts;
  }

  if (rating.count <= 0) return counts;
  const avg = Math.min(5, Math.max(1, rating.average));
  const lower = Math.floor(avg);
  if (lower >= 5) {
    counts[4] = rating.count;
    return counts;
  }
  const shareUpper = avg - lower;
  const upperCount = Math.round(rating.count * shareUpper);
  counts[lower] = upperCount;
  counts[lower - 1] = rating.count - upperCount;
  return counts;
}

/**
 * A reviewer's picture. An uploaded one wins; otherwise every review shares
 * the store's default face, which is what keeps a long list of reviews looking
 * like a list rather than a column of mismatched monogram circles.
 */
function Avatar({ url }: { url: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url || DEFAULT_REVIEWER_AVATAR}
      alt=""
      className="h-6 w-6 shrink-0 rounded-full object-cover"
    />
  );
}

/**
 * The mark beside a verified reviewer. Gumroad renders Boxicons' filled
 * check-circle here (`CheckCircle pack="filled"`, size-5) inside a tooltip
 * reading "Verified Buyer"; this is that glyph. The tick is cut out of the
 * disc rather than drawn on top, so the page shows through it — a white disc
 * with a dark tick on the dark theme, the reverse on the light one.
 */
function VerifiedBuyerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Verified Buyer"
      className="size-5 shrink-0 text-[var(--store-fg)]"
    >
      <path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm-1.999 14.413-3.713-3.705L7.7 11.292l2.299 2.295 5.294-5.294 1.414 1.414-6.706 6.706z" />
    </svg>
  );
}

export function RatingsPanel({
  rating,
  reviews,
  creator,
}: {
  rating: RatingSummary;
  reviews: PanelReview[];
  creator: CreatorSummary | null;
}) {
  const counts = distribution(reviews, rating);
  const total = counts.reduce((a, b) => a + b, 0);

  return (
    <section id="reviews" className="scroll-mt-24">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--store-line)] px-5 py-4">
        <h2 className="text-lg font-extrabold">Ratings</h2>
        {rating.count > 0 && (
          <StarRating
            average={rating.average}
            count={rating.count}
            size={14}
            label="ratings"
            className="text-[var(--store-fg-soft)]"
          />
        )}
      </div>

      {rating.count > 0 && (
        <div className="flex flex-col gap-1.5 border-b border-[var(--store-line)] px-5 py-4">
          {[5, 4, 3, 2, 1].map((star) => {
            const n = counts[star - 1];
            const pct = total > 0 ? Math.round((n / total) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-sm">
                <span className="w-14 shrink-0 text-[var(--store-fg-soft)]">
                  {star} star{star === 1 ? "" : "s"}
                </span>
                <span className="h-4 flex-1 border border-[var(--store-line)]">
                  <span
                    className="block h-full bg-[var(--store-fg)]"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="w-10 shrink-0 text-right tabular-nums text-[var(--store-fg-soft)]">
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="px-5 py-4">
        {reviews.length === 0 ? (
          <p className="text-sm text-[var(--store-fg-mute)]">No reviews yet.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {reviews.map((r) => (
              <li
                key={r.id}
                className="border-b border-[var(--store-line-faint)] pb-4 last:border-0 last:pb-0"
              >
                {/* Stars first, then the words, then who said them — the order
                    a reader actually scans a review in. */}
                <StarRating average={r.rating} size={13} showNumber={false} />
                {r.comment && (
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--store-fg-soft)]">
                    {r.comment}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <Avatar url={r.avatarUrl} />
                  <span className="truncate text-sm text-[var(--store-fg-mute)]">
                    {r.authorName}
                  </span>
                  {r.verified && (
                    <WithTooltip tip="Verified Buyer">
                      <VerifiedBuyerIcon />
                    </WithTooltip>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {creator && (
        <div className="border-t border-[var(--store-line)] px-5 py-4">
          <StarRating
            average={Number(creator.rating) || 0}
            size={16}
            showNumber={false}
          />
          <p className="mt-1.5 text-sm text-[var(--store-fg-soft)]">
            Creator rating: {creator.rating}
            {creator.reviewCount > 0 && (
              <>
                {" from "}
                <a
                  href={creator.storeUrl}
                  className="underline underline-offset-2 hover:text-[var(--store-fg)]"
                >
                  {creator.reviewCount.toLocaleString("en-IN")} verified reviews
                </a>
              </>
            )}
            {creator.productCount > 0 && (
              <>
                {" across "}
                {creator.productCount.toLocaleString("en-IN")} product
                {creator.productCount === 1 ? "" : "s"}
              </>
            )}
            .
          </p>
        </div>
      )}
    </section>
  );
}
