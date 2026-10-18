"use client";

import Link from "next/link";
import { useState } from "react";
import { Share2, Check } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { withOffer } from "@/lib/offers";
import type { Currency } from "@/lib/constants";

// Fixed bottom purchase bar shown on mobile while scrolling: price + share
// + a pink "I want this" that goes to checkout. Hidden on lg+ (the sidebar
// buy box takes over there).
export function MobilePurchaseBar({
  slug,
  currency,
  price,
  payWhatYouWant,
  offerId,
}: {
  slug: string;
  currency: Currency;
  /** The starting price with any offer already taken off. */
  price: number;
  payWhatYouWant: boolean;
  offerId?: string;
}) {
  const [copied, setCopied] = useState(false);
  const href = withOffer(
    `/checkout/${slug}?currency=${currency.toLowerCase()}&amount=${price}`,
    offerId
  );
  const label =
    price === 0 && !payWhatYouWant
      ? "Free"
      : formatMoney(price, currency) + (payWhatYouWant ? "+" : "");

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--store-line)] bg-[var(--store-bg)] px-4 py-3 lg:hidden">
      <div className="mx-auto flex max-w-[1440px] items-center gap-3">
        <span className="text-lg font-extrabold text-[var(--store-fg)]">{label}</span>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={copyLink}
            aria-label={copied ? "Link copied" : "Share"}
            className="flex h-11 w-12 items-center justify-center border border-[var(--store-line-soft)] text-[var(--store-fg)] transition-colors hover:bg-[var(--store-hover)]"
          >
            {copied ? <Check size={18} /> : <Share2 size={18} />}
          </button>
          <Link
            href={href}
            className="rounded-none bg-pink px-6 py-3 text-base font-bold text-black transition-opacity hover:opacity-90"
          >
            I want this!
          </Link>
        </div>
      </div>
    </div>
  );
}
