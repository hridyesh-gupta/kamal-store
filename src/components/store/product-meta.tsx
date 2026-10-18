import Link from "next/link";
import { TopCreatorBadge } from "./top-creator-badge";
import { WithTooltip } from "./with-tooltip";
import { StarRating } from "@/components/ui/star-rating";
import type { RatingSummary } from "@/lib/ratings";

/**
 * The strip of facts under a product title: price, who made it, how it's
 * rated, how many have sold.
 *
 * One row of cells divided by rules on desktop, the same cells stacked into
 * full-width rows on mobile — the layout Gumroad uses, and the reason it reads
 * as a spec table rather than a line of loose chips. The cell borders come
 * from `divide-*` so the strip keeps its shape however many cells it has.
 */
export function ProductMeta({
  priceLabel,
  oldPriceLabel,
  flagColor,
  storeName,
  avatarUrl,
  topCreator,
  rating,
  salesCount,
}: {
  priceLabel: string;
  /** Struck through before the price — a bundle's products bought separately. */
  oldPriceLabel?: string;
  flagColor: string;
  storeName: string;
  avatarUrl: string;
  topCreator: boolean;
  rating: RatingSummary;
  salesCount: number;
}) {
  const initial = storeName.charAt(0).toUpperCase();
  const cell =
    "flex items-center gap-2.5 px-4 py-3 text-sm text-[var(--store-fg-soft)] sm:px-5";

  return (
    <div className="flex flex-col divide-y divide-[var(--store-line)] sm:flex-row sm:flex-wrap sm:items-stretch sm:divide-x sm:divide-y-0">
      {/* Price. The flag keeps its own colour in both themes, so its label
          stays black rather than following the foreground token. */}
      <div className={`${cell} sm:pl-5 sm:pr-6`}>
        <span
          className="price-flag inline-block py-1 pl-3 pr-5 text-sm font-semibold text-black"
          style={{ backgroundColor: flagColor }}
        >
          {oldPriceLabel && (
            <>
              <s>{oldPriceLabel}</s>{" "}
            </>
          )}
          {priceLabel}
        </span>
      </div>

      <Link
        href="/"
        className={`${cell} transition-colors hover:text-[var(--store-fg)]`}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt=""
            className="h-6 w-6 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--store-hover)] text-xs font-bold">
            {initial}
          </span>
        )}
        <span className="truncate font-medium">{storeName}</span>
        {topCreator && (
          // Gumroad's own badge and tooltip, positioned above as theirs is.
          <WithTooltip tip="Top creator" position="top">
            <TopCreatorBadge />
            <span className="sr-only">Top creator</span>
          </WithTooltip>
        )}
      </Link>

      {rating.count > 0 && (
        <a href="#reviews" className={`${cell} transition-colors hover:text-[var(--store-fg)]`}>
          <StarRating
            average={rating.average}
            count={rating.count}
            size={15}
            label="ratings"
          />
        </a>
      )}

      {salesCount > 0 && (
        <div className={cell}>
          <span>
            <span className="font-medium text-[var(--store-fg)]">
              {salesCount.toLocaleString("en-IN")}
            </span>{" "}
            sold
          </span>
        </div>
      )}
    </div>
  );
}
