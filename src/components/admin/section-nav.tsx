"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type SectionNavItem = { id: string; label: string };

// Clears the sticky admin topbar when a section is scrolled into view. On
// small screens the rail itself sits above the content (see below), so it has
// to be cleared as well.
const TOP_OFFSET = 88;
const RAIL_TOP = 56;
const DESKTOP = "(min-width: 1024px)";

/**
 * Right-hand rail that jumps to a section of a long editor. The page keeps all
 * its fields on one screen — these only scroll, they don't split the form — so
 * a save still submits everything at once.
 *
 * Collapses to a horizontal strip above the content on small screens.
 */
export function SectionNav({ items }: { items: SectionNavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const key = useMemo(() => items.map((i) => i.id).join(","), [items]);
  const rail = useRef<HTMLElement>(null);

  const offset = () =>
    window.matchMedia(DESKTOP).matches
      ? TOP_OFFSET
      : RAIL_TOP + (rail.current?.offsetHeight ?? 0) + 8;

  useEffect(() => {
    const ids = key.split(",").filter(Boolean);
    if (!ids.length) return;

    // The current section is the last one whose top has passed under the
    // topbar. Cheap enough for a handful of panels, and unlike an observer it
    // also gives the right answer on the very first paint.
    const sync = () => {
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 8;
      if (atBottom) {
        // The last panel is often too short to ever reach the top band.
        setActive(ids[ids.length - 1]);
        return;
      }
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= offset() + 16) current = id;
      }
      setActive(current);
    };

    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [key]);

  function go(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - offset(),
      behavior: "smooth",
    });
    setActive(id);
  }

  return (
    <aside
      ref={rail}
      className="sticky top-14 z-10 w-full bg-[var(--admin-bg)] py-2 lg:top-20 lg:w-52 lg:shrink-0 lg:py-0"
    >
      <p className="mb-2 hidden text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)] lg:block">
        On this page
      </p>
      <nav className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => go(it.id)}
            aria-current={active === it.id ? "true" : undefined}
            className={`cursor-pointer whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
              active === it.id
                ? "bg-[#ff90e8] text-black"
                : "text-[var(--admin-muted)] hover:bg-[var(--admin-hover)] hover:text-[var(--admin-text)]"
            }`}
          >
            {it.label}
          </button>
        ))}
      </nav>
    </aside>
  );
}
