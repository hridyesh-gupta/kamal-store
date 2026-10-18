"use client";

import { useState } from "react";
import { GripVertical, Package } from "lucide-react";
import { StickySave } from "@/components/admin/sticky-save";
import { productStatus } from "@/lib/product-status";

export type LayoutProduct = {
  id: string;
  name: string;
  image: string;
  accentColor: string;
  published: boolean;
  archived: boolean;
};

export type LayoutGroup = {
  // null is the trailing "ungrouped" bucket the storefront renders last.
  sectionId: string | null;
  title: string;
  products: LayoutProduct[];
};

type Drag =
  | { type: "section"; group: number }
  | { type: "product"; group: number; index: number }
  | null;

function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * A shrunk-down map of the storefront: every section with its products in the
 * order shoppers see them. Dragging rearranges products inside a section, moves
 * them between sections, or reorders the sections themselves.
 *
 * The list reorders live under the cursor (dragover moves the item rather than
 * waiting for a drop), which is what makes plain HTML5 drag-and-drop feel like
 * a real sortable list without pulling in a library.
 */
export function StoreLayoutEditor({
  action,
  initial,
}: {
  action: (formData: FormData) => void | Promise<void>;
  initial: LayoutGroup[];
}) {
  const [groups, setGroups] = useState<LayoutGroup[]>(initial);
  const [drag, setDrag] = useState<Drag>(null);

  // The ungrouped bucket is always last on the storefront, so it never moves.
  const sortableCount = groups.filter((g) => g.sectionId).length;

  function onProductOver(group: number, index: number) {
    if (drag?.type !== "product") return;
    if (drag.group === group && drag.index === index) return;
    setGroups((prev) => {
      const next = prev.map((g) => ({ ...g, products: g.products.slice() }));
      const [item] = next[drag.group].products.splice(drag.index, 1);
      if (!item) return prev;
      next[group].products.splice(index, 0, item);
      return next;
    });
    setDrag({ type: "product", group, index });
  }

  function onGroupOver(group: number) {
    if (drag?.type === "product") {
      // Dropping onto the empty part of a group appends to it.
      const target = groups[group].products.length;
      if (drag.group === group && drag.index === target - 1) return;
      onProductOver(group, Math.max(0, target - (drag.group === group ? 1 : 0)));
      return;
    }
    if (drag?.type === "section") {
      if (drag.group === group || group >= sortableCount) return;
      setGroups((prev) => move(prev, drag.group, group));
      setDrag({ type: "section", group });
    }
  }

  return (
    <form action={action}>
      <input
        type="hidden"
        name="layout"
        value={JSON.stringify(
          groups.map((g) => ({
            sectionId: g.sectionId,
            productIds: g.products.map((p) => p.id),
          }))
        )}
      />

      <div className="flex flex-col gap-4">
        {groups.map((g, gi) => (
          <section
            key={g.sectionId ?? "__ungrouped"}
            onDragOver={(e) => {
              e.preventDefault();
              onGroupOver(gi);
            }}
            className={`rounded-2xl border bg-[var(--admin-panel)] transition-colors ${drag?.type === "section" && drag.group === gi
                ? "border-[#ff90e8]"
                : "border-[var(--admin-border)]"
              }`}
          >
            <header
              draggable={Boolean(g.sectionId)}
              onDragStart={() => setDrag({ type: "section", group: gi })}
              onDragEnd={() => setDrag(null)}
              className={`flex items-center gap-2 border-b border-[var(--admin-border)] px-4 py-3 ${g.sectionId ? "cursor-grab active:cursor-grabbing" : ""
                }`}
            >
              {g.sectionId ? (
                <GripVertical size={16} className="text-[var(--admin-muted)]" />
              ) : (
                <Package size={16} className="text-[var(--admin-muted)]" />
              )}
              <h2 className="flex-1 text-sm font-bold text-[var(--admin-text)]">
                {g.title}
              </h2>
              <span className="text-xs text-[var(--admin-muted)]">
                {g.products.length}{" "}
                {g.products.length === 1 ? "product" : "products"}
              </span>
            </header>

            <div className="flex flex-col gap-1.5 p-3">
              {g.products.length === 0 && (
                <p className="px-1 py-3 text-xs text-[var(--admin-muted)]">
                  Empty, drag a product here.
                </p>
              )}
              {g.products.map((p, pi) => {
                const held =
                  drag?.type === "product" &&
                  drag.group === gi &&
                  drag.index === pi;
                return (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDrag({ type: "product", group: gi, index: pi });
                    }}
                    onDragEnd={() => setDrag(null)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onProductOver(gi, pi);
                    }}
                    className={`flex cursor-grab items-center gap-3 rounded-xl border px-2.5 py-2 active:cursor-grabbing ${held
                        ? "border-[#ff90e8] bg-[#ff90e8]/10 opacity-60"
                        : "border-transparent bg-[var(--admin-bg)]"
                      }`}
                  >
                    <GripVertical
                      size={14}
                      className="flex-shrink-0 text-[var(--admin-muted)]"
                    />
                    <span
                      className="h-7 w-7 flex-shrink-0 overflow-hidden rounded-md"
                      style={{ backgroundColor: p.accentColor }}
                    >
                      {p.image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.image}
                          alt=""
                          className="h-full w-full object-cover"
                          draggable={false}
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--admin-text)]">
                      {p.name}
                    </span>
                    {productStatus(p).value !== "live" && (
                      <span className="flex-shrink-0 rounded-full bg-[var(--admin-hover)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
                        {productStatus(p).label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <StickySave label="Save layout" pendingLabel="Saving…" />
    </form>
  );
}
