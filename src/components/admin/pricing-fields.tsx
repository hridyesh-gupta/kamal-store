"use client";

import { useState } from "react";
import { Field, Input } from "@/components/ui/input";

/**
 * The pricing block, with the two ways of pricing a product kept apart.
 *
 * A product is priced *either* at a fixed amount *or* by a pay-what-you-want
 * floor — never both — but the form used to leave all four boxes live at once,
 * so it was possible to fill in a price and a minimum that disagreed and have
 * no idea which one the storefront would quote.
 *
 * The half that isn't in play is disabled and dimmed. Its value is still
 * submitted, from a hidden input, so switching the checkbox back and forth
 * never silently erases a price you typed earlier — a disabled input posts
 * nothing, and that would have read as "blank" and wiped the column.
 */

/** minor units -> major-unit string. null and 0 differ: blank vs free. */
const major = (v: number | null | undefined) =>
  v === null || v === undefined ? "" : (v / 100).toString();

export function PricingFields({
  priceInr,
  priceUsd,
  payWhatYouWant,
  minPriceInr,
  minPriceUsd,
}: {
  priceInr: number | null | undefined;
  priceUsd: number | null | undefined;
  payWhatYouWant: boolean | undefined;
  minPriceInr: number | null | undefined;
  minPriceUsd: number | null | undefined;
}) {
  const [pwyw, setPwyw] = useState(Boolean(payWhatYouWant));
  // Held in state so a value typed before the toggle survives the round trip.
  const [fixed, setFixed] = useState({
    priceInr: major(priceInr),
    priceUsd: major(priceUsd),
  });
  const [floor, setFloor] = useState({
    minPriceInr: major(minPriceInr ?? 0),
    minPriceUsd: major(minPriceUsd ?? 0),
  });

  const group = (off: boolean) =>
    off ? "pointer-events-none opacity-45" : undefined;

  return (
    <>
      <div className={`grid grid-cols-2 gap-4 ${group(pwyw) ?? ""}`}>
        <Field label="Price INR (₹)">
          <Input
            name={pwyw ? undefined : "priceInr"}
            type="number"
            step="1"
            min="0"
            disabled={pwyw}
            value={fixed.priceInr}
            onChange={(e) => setFixed({ ...fixed, priceInr: e.target.value })}
          />
        </Field>
        <Field label="Price USD ($)">
          <Input
            name={pwyw ? undefined : "priceUsd"}
            type="number"
            step="0.01"
            min="0"
            disabled={pwyw}
            value={fixed.priceUsd}
            onChange={(e) => setFixed({ ...fixed, priceUsd: e.target.value })}
          />
        </Field>
      </div>
      {/* Disabled inputs submit nothing, so the stored value is carried by
          these instead — the box is greyed out, not emptied. */}
      {pwyw && (
        <>
          <input type="hidden" name="priceInr" value={fixed.priceInr} />
          <input type="hidden" name="priceUsd" value={fixed.priceUsd} />
        </>
      )}

      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--admin-text)]">
        <input
          type="checkbox"
          name="payWhatYouWant"
          checked={pwyw}
          onChange={(e) => setPwyw(e.target.checked)}
          className="h-4 w-4 cursor-pointer rounded border border-[var(--admin-border)] accent-[#ff90e8]"
        />
        Pay what you want (buyer names their own price, at or above the minimum)
      </label>

      <div className={`grid grid-cols-2 gap-4 ${group(!pwyw) ?? ""}`}>
        <Field label="Minimum INR (₹)">
          <Input
            name={pwyw ? "minPriceInr" : undefined}
            type="number"
            step="1"
            min="0"
            disabled={!pwyw}
            value={floor.minPriceInr}
            onChange={(e) => setFloor({ ...floor, minPriceInr: e.target.value })}
          />
        </Field>
        <Field label="Minimum USD ($)">
          <Input
            name={pwyw ? "minPriceUsd" : undefined}
            type="number"
            step="0.01"
            min="0"
            disabled={!pwyw}
            value={floor.minPriceUsd}
            onChange={(e) => setFloor({ ...floor, minPriceUsd: e.target.value })}
          />
        </Field>
      </div>
      {!pwyw && (
        <>
          <input type="hidden" name="minPriceInr" value={floor.minPriceInr} />
          <input type="hidden" name="minPriceUsd" value={floor.minPriceUsd} />
        </>
      )}

      <p className="text-xs text-[var(--admin-muted)]">
        {pwyw
          ? "Buyers see the minimum as the price, with a “+”, and can pay more. Leave a currency's minimum at 0 to let them take it for nothing in that currency."
          : "Leave a currency blank to not sell in it — buyers who prefer it are quoted the other one instead. Type 0 to actually give the product away in that currency."}
      </p>
    </>
  );
}
