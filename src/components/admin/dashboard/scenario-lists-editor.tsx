"use client";

import { useState } from "react";
import { X, Plus, ChevronDown } from "lucide-react";

type Product = { id: string; name: string; image: string };
type TopRow = { name: string; sales: number; revenue: number; image: string };
type ActRow = { title: string; subtitle: string; timeAgo: string };

const inputCls =
  "rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg)] px-2.5 py-2 text-sm text-[var(--admin-text)] outline-none focus:border-[#ff90e8]";
const panelCls =
  "rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5";

function Thumb({ src }: { src?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="h-8 w-8 flex-shrink-0 rounded-md object-cover"
    />
  ) : (
    <span className="h-8 w-8 flex-shrink-0 rounded-md bg-[#ff90e8]/20" />
  );
}

// Dropdown of the store's products, each showing its square cover image.
function ProductPicker({
  products,
  onPick,
}: {
  products: Product[];
  onPick: (p: Product) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-elev)] px-2.5 py-2 text-sm font-medium text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
      >
        From products <ChevronDown size={14} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-1 max-h-64 w-64 overflow-auto rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-1 shadow-lg">
            {products.length === 0 ? (
              <div className="px-3 py-2 text-sm text-[var(--admin-muted)]">
                No products yet
              </div>
            ) : (
              products.map((pr) => (
                <button
                  type="button"
                  key={pr.id}
                  onClick={() => {
                    onPick(pr);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--admin-hover)]"
                >
                  <Thumb src={pr.image} />
                  <span className="min-w-0 flex-1 truncate text-sm text-[var(--admin-text)]">
                    {pr.name}
                  </span>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function ScenarioListsEditor({
  products,
  initialTop,
  initialActivity,
}: {
  products: Product[];
  initialTop: TopRow[];
  initialActivity: ActRow[];
}) {
  const [top, setTop] = useState<TopRow[]>(initialTop);
  const [acts, setActs] = useState<ActRow[]>(initialActivity);

  const setTopRow = (i: number, patch: Partial<TopRow>) =>
    setTop((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const setActRow = (i: number, patch: Partial<ActRow>) =>
    setActs((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const addBtn =
    "mt-3 flex items-center gap-1 rounded-lg border border-[var(--admin-border)] px-3 py-1.5 text-sm font-medium text-[var(--admin-text)] hover:bg-[var(--admin-hover)]";
  const rmBtn =
    "rounded-lg p-2 text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]";

  return (
    <>
      {/* Serialized for the server action */}
      <input type="hidden" name="topProductsJson" value={JSON.stringify(top)} />
      <input
        type="hidden"
        name="recentActivityJson"
        value={JSON.stringify(acts)}
      />

      {/* Top products */}
      <section id="top-products" className={panelCls}>
        <h2 className="mb-1 text-base font-bold text-[var(--admin-text)]">
          Top products
        </h2>
        <p className="mb-4 text-xs text-[var(--admin-muted)]">
          Pick from your products (cover image included) or type a custom name.
        </p>
        <div className="flex flex-col gap-2">
          {top.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Thumb src={r.image} />
              <input
                className={`${inputCls} min-w-[140px] flex-1`}
                placeholder="Product name"
                value={r.name}
                onChange={(e) => setTopRow(i, { name: e.target.value })}
              />
              <ProductPicker
                products={products}
                onPick={(p) => setTopRow(i, { name: p.name, image: p.image })}
              />
              <input
                className={`${inputCls} w-20`}
                type="number"
                min={0}
                placeholder="sales"
                value={r.sales}
                onChange={(e) => setTopRow(i, { sales: Number(e.target.value) })}
              />
              <input
                className={`${inputCls} w-24`}
                type="number"
                min={0}
                step="0.01"
                placeholder="revenue"
                value={r.revenue}
                onChange={(e) =>
                  setTopRow(i, { revenue: Number(e.target.value) })
                }
              />
              <button
                type="button"
                aria-label="Remove"
                onClick={() => setTop((rows) => rows.filter((_, j) => j !== i))}
                className={rmBtn}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            setTop((rows) => [
              ...rows,
              { name: "", sales: 0, revenue: 0, image: "" },
            ])
          }
          className={addBtn}
        >
          <Plus size={15} /> Add product
        </button>
      </section>

      {/* Recent activity */}
      <section id="recent-activity" className={panelCls}>
        <h2 className="mb-1 text-base font-bold text-[var(--admin-text)]">
          Recent activity
        </h2>
        <p className="mb-4 text-xs text-[var(--admin-muted)]">
          Pick a product to fill the line, or type a custom entry.
        </p>
        <div className="flex flex-col gap-2">
          {acts.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input
                className={`${inputCls} w-28`}
                placeholder="Title"
                value={r.title}
                onChange={(e) => setActRow(i, { title: e.target.value })}
              />
              <input
                className={`${inputCls} min-w-[140px] flex-1`}
                placeholder="Subtitle"
                value={r.subtitle}
                onChange={(e) => setActRow(i, { subtitle: e.target.value })}
              />
              <ProductPicker
                products={products}
                onPick={(p) =>
                  setActRow(i, {
                    title: r.title || "New sale",
                    subtitle: p.name,
                  })
                }
              />
              <input
                className={`${inputCls} w-24`}
                placeholder="time ago"
                value={r.timeAgo}
                onChange={(e) => setActRow(i, { timeAgo: e.target.value })}
              />
              <button
                type="button"
                aria-label="Remove"
                onClick={() => setActs((rows) => rows.filter((_, j) => j !== i))}
                className={rmBtn}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            setActs((rows) => [
              ...rows,
              { title: "New sale", subtitle: "", timeAgo: "" },
            ])
          }
          className={addBtn}
        >
          <Plus size={15} /> Add activity
        </button>
      </section>
    </>
  );
}
