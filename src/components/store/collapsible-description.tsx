"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

/**
 * The product description, clamped behind a "Read more" on small screens.
 *
 * A long description on a phone pushes the price, the buy button and every
 * review below several screens of scrolling, so the fold has to be somewhere.
 * On desktop there is no such pressure and the whole thing renders open.
 *
 * The clamp is only applied when the content is actually taller than the fold
 * — a three-line description with a "Read more" under it is just a worse
 * three-line description.
 */
const COLLAPSED_PX = 340;

export function CollapsibleDescription({ html }: { html: string }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > COLLAPSED_PX + 40);
    check();
    // Images and webfonts land after first paint and change the height.
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [html]);

  const clamped = overflows && !expanded;

  return (
    <div>
      <div className="relative">
        {/* The clamp is a class, not an inline style: an inline max-height
            would win over any desktop media query trying to lift it. */}
        <div
          ref={bodyRef}
          className={`store-prose ${clamped ? "store-desc-clamp" : ""}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {clamped && (
          // Fades the clipped edge instead of guillotining a line of text.
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 lg:hidden"
            style={{
              background:
                "linear-gradient(to bottom, transparent, var(--store-bg))",
            }}
          />
        )}
      </div>

      {overflows && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-3 flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[var(--store-fg)] underline underline-offset-4 lg:hidden"
        >
          <ChevronDown
            size={16}
            className={`transition-transform ${expanded ? "rotate-180" : ""}`}
          />
          {expanded ? "Read less" : "Read more"}
        </button>
      )}
    </div>
  );
}
