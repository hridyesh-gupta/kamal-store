"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StarRating } from "@/components/ui/star-rating";

/**
 * The bar that slides in once the page's own buy button has scrolled away.
 *
 * Desktop only: on mobile the fixed bottom purchase bar already keeps a price
 * and a CTA on screen, and stacking a second one would eat the viewport from
 * both ends.
 *
 * It watches the real buy box rather than a scroll offset, so it appears at
 * exactly the moment the button it replaces stops being reachable — a fixed
 * threshold would be wrong for every product with a different cover height.
 */
export function StickyProductBar({
  name,
  priceLabel,
  oldPriceLabel,
  flagColor,
  href,
  rating,
  watchId,
}: {
  name: string;
  priceLabel: string;
  /** Struck through before the price, as on the page's own price flag. */
  oldPriceLabel?: string;
  flagColor: string;
  href: string;
  rating: { average: number; count: number };
  /** Element whose visibility decides whether the bar is needed. */
  watchId: string;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShow(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { threshold: 0 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);

  return (
    <div
      aria-hidden={!show}
      className={`fixed inset-x-0 top-0 z-50 hidden border-b border-[var(--store-line)] bg-[var(--store-bg)] transition-transform duration-200 lg:block ${
        show ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="mx-auto flex w-full max-w-[1280px] items-center gap-4 px-5 py-3">
        <span
          className="price-flag inline-block shrink-0 py-1 pl-3 pr-5 text-sm font-semibold text-black"
          style={{ backgroundColor: flagColor }}
        >
          {oldPriceLabel && (
            <>
              <s>{oldPriceLabel}</s>{" "}
            </>
          )}
          {priceLabel}
        </span>
        <span className="min-w-0 flex-1 truncate font-bold">{name}</span>
        {rating.count > 0 && (
          <StarRating
            average={rating.average}
            count={rating.count}
            size={14}
            label="ratings"
            className="shrink-0 text-[var(--store-fg-soft)]"
          />
        )}
        <Link
          href={href}
          // Not focusable while hidden, or Tab lands on an invisible button.
          tabIndex={show ? undefined : -1}
          className="shrink-0 bg-pink px-6 py-2.5 text-base font-bold text-black transition-opacity hover:opacity-90"
        >
          I want this!
        </Link>
      </div>
    </div>
  );
}
