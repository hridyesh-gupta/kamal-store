import type { Badge } from "@/components/ui/badge";

type BadgeColor = NonNullable<Parameters<typeof Badge>[0]["color"]>;

/**
 * The three states a product can be in, from the two columns that carry them.
 *
 * Hiding also unpublishes (see `setArchived`), so **every** hidden product has
 * `published: false`. Testing `published` on its own therefore labels hidden
 * products "Draft", which is wrong in a way that matters: a draft is something
 * still being written, a hidden product is one deliberately taken off the
 * store but kept for its sales history. Anything that shows product status
 * reads it from here so the two can never drift apart again.
 */
export type ProductState = { published: boolean; archived: boolean };

export type ProductStatusMeta = {
  value: "live" | "hidden" | "draft";
  label: string;
  color: BadgeColor;
  /** Lower-case parenthetical for select options and inline lists. */
  suffix: string;
};

export function productStatus(p: ProductState): ProductStatusMeta {
  if (p.archived)
    return { value: "hidden", label: "Hidden", color: "yellow", suffix: " (hidden)" };
  if (!p.published)
    return { value: "draft", label: "Draft", color: "white", suffix: " (draft)" };
  return { value: "live", label: "Live", color: "green", suffix: "" };
}

/** "hidden" / "a draft", for sentences that explain why something is invisible. */
export function productStateWord(p: ProductState): string {
  return p.archived ? "hidden" : "a draft";
}
