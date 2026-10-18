"use client";

import { useId } from "react";

/**
 * A hover/focus tooltip with an arrow, ported from Gumroad's own `WithTooltip`
 * (antiwork/gumroad, app/javascript/components/WithTooltip.tsx) so badges on
 * the storefront behave the way the pages they are modelled on do.
 *
 * Their `bg-primary` / `text-primary-foreground` map onto the store tokens: a
 * black tip with white text on the light theme, white with black on the dark.
 */
type Position = "top" | "bottom";

const POSITION: Record<Position, { tip: string; arrow: string }> = {
  top: {
    tip: "bottom-full -translate-y-2 left-1/2 -translate-x-1/2",
    arrow: "top-full border-t-[var(--store-fg)] left-1/2 -translate-x-1/2",
  },
  bottom: {
    tip: "top-full translate-y-2 left-1/2 -translate-x-1/2",
    arrow: "bottom-full border-b-[var(--store-fg)] left-1/2 -translate-x-1/2",
  },
};

export function WithTooltip({
  tip,
  position = "bottom",
  children,
}: {
  tip: string;
  position?: Position;
  children: React.ReactNode;
}) {
  const id = useId();
  const pos = POSITION[position];

  return (
    <span className="group/tooltip relative inline-grid shrink-0">
      <span aria-describedby={id} style={{ display: "contents" }}>
        {children}
      </span>
      <span
        role="tooltip"
        id={id}
        className={`pointer-events-none absolute z-30 hidden w-40 max-w-max rounded-md bg-[var(--store-fg)] p-3 font-normal text-[var(--store-bg)] group-focus-within/tooltip:block group-hover/tooltip:block ${pos.tip}`}
      >
        <span className={`absolute border-6 border-transparent ${pos.arrow}`} />
        {tip}
      </span>
    </span>
  );
}
