"use client";

import { useState } from "react";
import { ProductCard, type ProductCardData } from "./product-card";
import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/constants";
import type { RatingSummary } from "@/lib/ratings";

export type StoreTabItem = {
  data: ProductCardData;
  rating: RatingSummary;
};

// A named group of products within a tab. `title` is null for ungrouped
// products, which render without a heading.
export type StoreGroup = {
  title: string | null;
  items: StoreTabItem[];
};

// The Premium / Free Guides tabs + grouped product grid from the Gumroad store
// layout. "Premium" holds paid products, "Free Guides" holds anything at zero.
// A tab only appears when it has at least one product.
export function StoreTabs({
  premium,
  free,
  currency,
}: {
  premium: StoreGroup[];
  free: StoreGroup[];
  currency: Currency;
}) {
  const hasPremium = premium.length > 0;
  const hasFree = free.length > 0;

  const [tab, setTab] = useState<"premium" | "free">(
    hasPremium ? "premium" : "free"
  );
  const active = tab === "premium" ? premium : free;

  return (
    <div>
      {(hasPremium ? 1 : 0) + (hasFree ? 1 : 0) > 0 && (
        <div className="flex items-center gap-3">
          {hasPremium && (
            <TabButton
              active={tab === "premium"}
              onClick={() => setTab("premium")}
            >
              Premium
            </TabButton>
          )}
          {hasFree && (
            <TabButton active={tab === "free"} onClick={() => setTab("free")}>
              Free Guides 🎁
            </TabButton>
          )}
        </div>
      )}

      <div className="mt-7 border-t border-[var(--store-line)] pt-9">
        {active.map((group, i) => (
          <section
            key={group.title ?? "__ungrouped"}
            className={cn(i > 0 && "mt-14 border-t border-[var(--store-line)] pt-14")}
          >
            {group.title && (
              <h2 className="mb-7 text-2xl font-extrabold tracking-tight">
                {group.title}
              </h2>
            )}
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {group.items.map((it) => (
                <ProductCard
                  key={it.data.slug}
                  product={it.data}
                  currency={currency}
                  rating={it.rating}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full px-5 py-2 text-base font-medium transition-colors",
        active
          ? "border border-[var(--store-line)] text-[var(--store-fg)]"
          : "border border-transparent text-[var(--store-fg-mute)] hover:text-[var(--store-fg)]"
      )}
    >
      {children}
    </button>
  );
}
