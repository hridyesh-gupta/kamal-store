import Link from "next/link";
import { Star } from "lucide-react";
import type { StoreChrome } from "@/lib/store-chrome";
import { SubscribeForm } from "./subscribe-form";
import { CurrencyAutoDetect } from "./currency-auto-detect";
import { SocialIconLink, splitSocials } from "./social-links";

// Shared storefront header markup. On mobile the store name gets its own row,
// the optional rating line sits below it, then the subscribe box drops to a
// full-width row; on desktop name + rating sit inline on the left and the
// subscribe box on the right. Only the primary social handle appears here
// (the rest live in the footer).
//
// It takes its data as props, so the client-side error page can render the
// same header StoreHeader renders on the server.
export function StoreHeaderView({
  chrome,
  currencyStale = false,
  detectCurrency = true,
}: {
  chrome: StoreChrome;
  currencyStale?: boolean;
  /** Off on the error page, where re-detecting would only refresh a broken page. */
  detectCurrency?: boolean;
}) {
  const initial = chrome.storeName.charAt(0).toUpperCase();
  const { primary } = splitSocials(chrome);

  // Optional social-proof line, e.g. "★ 4.8 from 77 verified reviews across 8
  // products". A blank rating hides it entirely; each count is dropped when 0.
  const rating = chrome.headerRating.trim();
  const ratingSegments = [
    chrome.headerReviewCount > 0
      ? `from ${chrome.headerReviewCount.toLocaleString()} verified reviews`
      : null,
    chrome.headerProductCount > 0
      ? `across ${chrome.headerProductCount} products`
      : null,
  ].filter(Boolean);
  const ratingText = [rating, ...ratingSegments].join(" ");

  return (
    <header className="border-b border-[var(--store-line)]">
      {detectCurrency && <CurrencyAutoDetect stale={currencyStale} />}
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-10">
        {/* Identity: name row (+ mobile social), rating below on mobile /
            inline to the right of the name on desktop. */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-3">
              {chrome.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={chrome.avatarUrl}
                  alt={chrome.storeName}
                  className="h-10 w-10 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--store-hover)] text-base font-bold">
                  {initial}
                </span>
              )}
              <span className="text-lg font-bold tracking-tight sm:text-xl">
                {chrome.storeName}
              </span>
            </Link>
            {/* Primary social sits on row 1 (right) on mobile */}
            {primary && (
              <div className="sm:hidden">
                <SocialIconLink item={primary} />
              </div>
            )}
          </div>

          {rating && (
            <span className="flex items-center gap-1.5 text-sm text-[var(--store-fg-mute)]">
              <Star
                size={14}
                strokeWidth={0}
                className="shrink-0 fill-[var(--store-fg-soft)] text-[var(--store-fg-soft)]"
              />
              {ratingText}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1 sm:flex-none">
            <SubscribeForm />
          </div>
          {primary && (
            <div className="hidden sm:block">
              <SocialIconLink item={primary} />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
