"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatAdminPrices, formatOptionalMoney } from "@/lib/money";
import { standalonePrice } from "@/lib/bundles";
import { productStatus } from "@/lib/product-status";
import type { Currency } from "@/lib/constants";
import { moveItem, useDragReorder } from "./upload-shared";

export type BundleOption = {
  id: string;
  name: string;
  published: boolean;
  archived: boolean;
  coverImageUrl: string;
  accentColor: string;
  priceInr: number | null;
  priceUsd: number | null;
  payWhatYouWant: boolean;
  minPriceInr: number;
  minPriceUsd: number;
};

const CURRENCIES: Currency[] = ["INR", "USD"];

/** Why a product is not on sale, when it is not. Live products carry no chip. */
function StatusBadge({ option }: { option: BundleOption }) {
  const status = productStatus(option);
  if (status.value === "live") return null;
  return <Badge color={status.color}>{status.label}</Badge>;
}

function Thumb({ option }: { option: BundleOption }) {
  return (
    <span
      className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg border border-[var(--admin-border)]"
      style={{ backgroundColor: option.accentColor }}
    >
      {option.coverImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={option.coverImageUrl} alt="" className="h-full w-full object-cover" />
      )}
    </span>
  );
}

/**
 * Picks the products a bundle contains, from the ones already in the store.
 *
 * The same two halves as Gumroad's bundle editor: every product with a tick
 * box, and the chosen ones as an ordered list with a Remove link. That order is
 * the order the bundle's page and its buyers' purchase page list them in, so
 * the chosen list can be dragged like the gallery and the files.
 *
 * Writes the chosen ids, in order, as JSON into a hidden input named `name`.
 */
export function BundleProductsField({
  name,
  options,
  defaultValue = [],
}: {
  name: string;
  options: BundleOption[];
  defaultValue?: string[];
}) {
  const byId = new Map(options.map((o) => [o.id, o]));
  // A product deleted since the bundle was saved has no option any more, and
  // is dropped rather than submitted again.
  const [selected, setSelected] = useState<string[]>(() =>
    defaultValue.filter((id) => options.some((o) => o.id === id))
  );
  const [query, setQuery] = useState("");
  const reorder = useDragReorder((from, to) =>
    setSelected((prev) => moveItem(prev, from, to))
  );

  const chosen = selected.flatMap((id) => {
    const option = byId.get(id);
    return option ? [option] : [];
  });
  const q = query.trim().toLowerCase();
  const listed = q
    ? options.filter((o) => o.name.toLowerCase().includes(q))
    : options;

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <input type="hidden" name={name} value={JSON.stringify(selected)} />

      {chosen.length > 0 && (
        <div>
          <ul className="flex flex-col gap-2">
            {chosen.map((option, i) => (
              <li
                key={option.id}
                {...reorder.itemProps(i)}
                aria-label={`${option.name}. Drag to reorder, or use the arrow keys.`}
                className={`flex cursor-grab items-center gap-3 rounded-xl border bg-[var(--admin-bg)] p-2 text-sm outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#ff90e8] ${
                  reorder.dragging === i ? "opacity-40" : ""
                } ${
                  reorder.over === i && reorder.dragging !== i
                    ? "border-[#c026a0]"
                    : "border-[var(--admin-border)]"
                }`}
              >
                <GripVertical size={14} className="shrink-0 text-[var(--admin-muted)]" />
                <Thumb option={option} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{option.name}</span>
                  <span className="block text-xs text-[var(--admin-muted)]">
                    {formatAdminPrices(option)}
                  </span>
                </span>
                <StatusBadge option={option} />
                <button
                  type="button"
                  onClick={() => toggle(option.id)}
                  className="flex-shrink-0 cursor-pointer px-1 font-semibold text-[#dc341e] hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[var(--admin-muted)]">
            Bought separately:{" "}
            {CURRENCIES.map((currency) =>
              formatOptionalMoney(standalonePrice(chosen, currency), currency)
            ).join(" / ")}
          </p>
        </div>
      )}

      {options.length === 0 ? (
        <p className="text-sm text-[var(--admin-muted)]">
          There are no products to add yet. A bundle contains products, not
          other bundles.
        </p>
      ) : (
        <div>
          {options.length > 8 && (
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="mb-2"
            />
          )}
          <ul className="flex max-h-96 flex-col overflow-y-auto rounded-xl border border-[var(--admin-border)]">
            {listed.map((option) => (
              <li
                key={option.id}
                className="border-[var(--admin-border)] not-first:border-t"
              >
                <label className="flex cursor-pointer items-center gap-3 p-2.5 text-sm hover:bg-[var(--admin-hover)]">
                  <Thumb option={option} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{option.name}</span>
                    <span className="block text-xs text-[var(--admin-muted)]">
                      {formatAdminPrices(option)}
                    </span>
                  </span>
                  <StatusBadge option={option} />
                  <input
                    type="checkbox"
                    checked={selected.includes(option.id)}
                    onChange={() => toggle(option.id)}
                    className="h-4 w-4 flex-shrink-0 cursor-pointer accent-[#ff90e8]"
                  />
                </label>
              </li>
            ))}
            {listed.length === 0 && (
              <li className="p-3 text-sm text-[var(--admin-muted)]">
                No products match “{query.trim()}”.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
