import Link from "next/link";
import { Star } from "lucide-react";
import { applyPercent, formatStartingPrice, resolvePrice } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/constants";
import type { RatingSummary } from "@/lib/ratings";

export type ProductCardData = {
  slug: string;
  name: string;
  summary: string;
  coverImageUrl: string;
  accentColor: string;
  flagColor: string;
  priceInr: number | null;
  priceUsd: number | null;
  payWhatYouWant: boolean;
  minPriceInr: number;
  minPriceUsd: number;
};

// Gumroad-style storefront card: white-bordered box with a square cover, a body
// (title + compact rating), and the price in its own footer row separated by a
// white divider. Hover sweeps a diagonal white reflection and casts an offset
// white hard shadow.
export function ProductCard({
  product,
  currency,
  rating,
  href,
  discountPercent = 0,
  description,
  className,
}: {
  product: ProductCardData;
  currency: Currency;
  rating: RatingSummary;
  /** Where the card goes. An offer's link carries its id. */
  href?: string;
  /** An offer's discount: taken off the price, with the old price struck through. */
  discountPercent?: number;
  /** An offer's pitch, under the name. */
  description?: string;
  className?: string;
}) {
  // The card may end up showing a currency the visitor didn't pick: a product
  // priced only in dollars is a $ card even in India, which is the honest
  // answer where "₹0" was a lie.
  const resolved = resolvePrice(product, currency);
  const discounted = discountPercent > 0;
  const startingAmount = applyPercent(resolved.startingAmount, discountPercent);
  const price = discounted
    ? {
        ...resolved,
        amount: applyPercent(resolved.amount, discountPercent),
        startingAmount,
        isFree: startingAmount === 0,
      }
    : resolved;
  // One shared helper, so a product cannot read "₹0+" on its card and "Free"
  // on its own page — which is exactly what three hand-rolled copies of this
  // produced. "+" belongs to pay-what-you-want and nothing else.
  const priceLabel = formatStartingPrice(price, product.payWhatYouWant);
  // Gumroad's PriceTag strikes the old price through inside the same flag.
  const oldPriceLabel = discounted
    ? formatStartingPrice(resolved, product.payWhatYouWant)
    : null;
  const flagColor = product.flagColor || product.accentColor;

  return (
    <Link
      href={href ?? `/l/${product.slug}`}
      className={cn(
        "group relative flex flex-col overflow-hidden border border-[var(--store-line)] bg-[var(--store-bg)] transition-[transform,box-shadow] duration-150 ease-out hover:-translate-x-[3px] hover:-translate-y-[3px] hover:shadow-[7px_7px_0_0_#ffffff]",
        className
      )}
    >
      <div
        className="aspect-square w-full overflow-hidden border-b border-[var(--store-line)]"
        style={{ backgroundColor: product.accentColor }}
      >
        {product.coverImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.coverImageUrl}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        )}
      </div>

      {/* Diagonal white reflection that sweeps across on hover. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      >
        <span className="absolute inset-y-0 left-0 w-1/3 -translate-x-[250%] -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[500%]" />
      </span>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <h3 className="text-lg font-bold leading-snug text-[var(--store-fg)] sm:text-xl">
          {product.name}
        </h3>
        {description && (
          <p className="line-clamp-2 text-sm text-[var(--store-fg-mute)]">{description}</p>
        )}
        {rating.count > 0 && (
          <div className="flex items-center gap-1.5 text-base">
            <Star size={18} className="fill-[var(--store-fg)] text-[var(--store-fg)]" strokeWidth={0} />
            <span className="text-[var(--store-fg)]">{rating.average.toFixed(1)}</span>
            <span className="text-[var(--store-fg-mute)]">({rating.count})</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--store-line)] p-3">
        <span
          className="price-flag inline-block whitespace-nowrap py-1.5 pl-3.5 pr-6 text-base font-semibold text-black"
          style={{ backgroundColor: flagColor }}
        >
          {oldPriceLabel && (
            <>
              <s>{oldPriceLabel}</s>{" "}
            </>
          )}
          {priceLabel}
        </span>
        {discounted && (
          <span className="text-sm font-bold text-green-400">−{discountPercent}%</span>
        )}
      </div>
    </Link>
  );
}
