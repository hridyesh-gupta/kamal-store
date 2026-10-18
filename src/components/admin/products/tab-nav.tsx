import Link from "next/link";
import { cn } from "@/lib/utils";

export type ProductTab = "active" | "hidden";

export function parseProductTab(raw: string | undefined): ProductTab {
  return raw === "hidden" ? "hidden" : "active";
}

export function productTabLabel(tab: ProductTab): string {
  return tab === "hidden" ? "Hidden" : "Active";
}

/**
 * Links rather than client state, so each tab is a page you can bookmark, and
 * switching tabs drops the paging/sort params - they describe a list you are
 * no longer looking at.
 *
 * The count sits on the pill so the Hidden tab is worth a glance even when you
 * are not in it; an empty one reads as "nothing is hidden" without a click.
 */
export function ProductTabNav({
  current,
  activeCount,
  hiddenCount,
}: {
  current: ProductTab;
  activeCount: number;
  hiddenCount: number;
}) {
  const tabs: { value: ProductTab; label: string; count: number }[] = [
    { value: "active", label: "Active", count: activeCount },
    { value: "hidden", label: "Hidden", count: hiddenCount },
  ];

  return (
    <nav
      aria-label="Product lists"
      className="mb-5 flex flex-wrap gap-2 border-b border-[var(--admin-border)] pb-3"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          href={
            tab.value === "active"
              ? "/admin/products"
              : `/admin/products?tab=${tab.value}`
          }
          scroll={false}
          aria-current={tab.value === current ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
            tab.value === current
              ? "bg-[var(--admin-text)] text-[var(--admin-panel)]"
              : "text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]"
          )}
        >
          {tab.label}
          <span className="ml-1.5 opacity-60">{tab.count}</span>
        </Link>
      ))}
    </nav>
  );
}
