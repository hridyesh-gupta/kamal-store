"use client";

import { useState } from "react";
import Link from "next/link";
import { Share2, Check } from "lucide-react";
import { StarRating } from "@/components/ui/star-rating";
import { applyPercent, formatMoney, symbolFor } from "@/lib/money";
import { withOffer } from "@/lib/offers";
import type { Currency } from "@/lib/constants";

// The Gumroad right-rail purchase box. Handles pay-what-you-want amount entry
// and links into checkout with the chosen amount + currency.
export function BuyBox({
  slug,
  currency,
  price,
  payWhatYouWant,
  minPrice,
  salesCount,
  rating,
  offerId,
  offerPercent = 0,
}: {
  slug: string;
  currency: Currency;
  price: number; // minor units, before any offer
  payWhatYouWant: boolean;
  minPrice: number; // minor units, before any offer
  salesCount: number;
  rating: { average: number; count: number };
  /** Set when the buyer arrived from an offer card that promised a discount. */
  offerId?: string;
  offerPercent?: number;
}) {
  // The least the buyer can pay, and what it was before the offer. An offer
  // lowers the price of a fixed-price product and the *minimum* of a
  // pay-what-you-want one — the same rule computeChargeBase charges by, so the
  // floor printed here is the floor the checkout enforces.
  const listFloor = payWhatYouWant ? minPrice : price;
  const floor = applyPercent(listFloor, offerPercent);

  // Seed the box with the floor, not the list price: a pay-what-you-want
  // product can have a blank price and a real minimum, and starting the buyer
  // at a number they'd be bounced off is just a wasted click.
  const [amountMajor, setAmountMajor] = useState<string>(
    floor > 0 ? (floor / 100).toString() : ""
  );
  const [copied, setCopied] = useState(false);

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const chosenMinor = Math.round((parseFloat(amountMajor) || 0) * 100);
  // Below the floor there is nothing to buy, so the button stops being a link.
  // It used to stay live and quietly send the buyer on at the floor instead of
  // the amount they typed — so ₹1 looked accepted.
  const belowMin = payWhatYouWant && chosenMinor < floor;

  const href = withOffer(
    `/checkout/${slug}?currency=${currency.toLowerCase()}&amount=${
      payWhatYouWant ? chosenMinor : price
    }`,
    offerId
  );

  const plus = payWhatYouWant ? "+" : "";
  const buttonCls =
    "flex-1 rounded-none bg-pink px-6 py-3 text-center text-lg font-bold text-black transition-opacity";

  return (
    // The buy box is one panel inside the product card now, so it draws only
    // the rule under itself; the card supplies the outer border.
    <div className="border-b border-[var(--store-line)] bg-[var(--store-bg)] p-5 text-[var(--store-fg)]">
      <div className="mb-4">
        {/* The "+" sits against the number, and the struck-through price
            carries one too, so it reads as "this or more" rather than as a sum
            of the two figures. */}
        <div className="text-3xl font-extrabold">
          {floor === 0 && !payWhatYouWant ? "Free" : formatMoney(floor, currency)}
          {plus && <span className="text-lg font-bold">{plus}</span>}
          {offerPercent > 0 && (
            <span className="ml-2 text-lg font-bold text-[var(--store-fg-faint)] line-through">
              {formatMoney(listFloor, currency)}
              {plus}
            </span>
          )}
        </div>
        {offerPercent > 0 && (
          <p className="mt-1 text-sm font-bold text-green-400">
            {offerPercent}% off applied
          </p>
        )}
      </div>

      {payWhatYouWant && (
        <label className="mb-3 block text-sm font-medium text-[var(--store-fg-soft)]">
          Name a fair price
          <div className="mt-1 flex items-center border border-[var(--store-line-soft)] bg-transparent">
            <span className="px-3 font-bold">{symbolFor(currency)}</span>
            <input
              type="number"
              inputMode="decimal"
              min={floor / 100}
              // A discounted floor usually has paise in it (₹475.95), which a
              // step of 1 would flag as invalid; "any" keeps the arrows at 1.
              step="any"
              value={amountMajor}
              onChange={(e) => setAmountMajor(e.target.value)}
              aria-invalid={belowMin}
              className="w-full bg-transparent py-2 pr-3 text-[var(--store-fg)] outline-none"
            />
          </div>
          {belowMin && (
            <span className="mt-1 block text-xs text-red-400">
              Minimum is {formatMoney(floor, currency)}
            </span>
          )}
        </label>
      )}

      <div className="flex gap-2">
        {belowMin ? (
          <button
            type="button"
            disabled
            className={`${buttonCls} cursor-not-allowed opacity-50`}
          >
            I want this!
          </button>
        ) : (
          <Link href={href} className={`${buttonCls} hover:opacity-90`}>
            I want this!
          </Link>
        )}
        <button
          type="button"
          onClick={copyLink}
          aria-label={copied ? "Link copied" : "Share"}
          title={copied ? "Link copied!" : "Copy link"}
          className="flex w-12 flex-shrink-0 items-center justify-center border border-[var(--store-line-soft)] text-[var(--store-fg)] transition-colors hover:bg-[var(--store-hover)]"
        >
          {copied ? <Check size={18} /> : <Share2 size={18} />}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-[var(--store-fg-mute)]">
        {rating.count > 0 ? (
          <StarRating average={rating.average} count={rating.count} size={14} />
        ) : (
          <span>New</span>
        )}
        <span>{salesCount.toLocaleString("en-IN")} sold</span>
      </div>
    </div>
  );
}
