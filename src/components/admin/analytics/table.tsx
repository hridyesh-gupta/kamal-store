import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_SIZES, pageWindow, type TableNav } from "@/lib/table-params";

// Shared building blocks for the admin report tables (soft admin theme): the
// frame, sortable headers, and the pager that goes under every one of them.

export function AnalyticsHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-5">
      <Link
        href="/admin/analytics"
        className="text-sm font-medium text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
      >
        ← Analytics
      </Link>
      <h1 className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1 text-sm text-[var(--admin-muted)]">{subtitle}</p>
      )}
    </div>
  );
}

export function Table({
  children,
  wide,
}: {
  children: React.ReactNode;
  /** For tables with a column per source: scroll sideways rather than squeeze. */
  wide?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)]">
      <table
        className={
          "w-full border-collapse text-sm " +
          (wide ? "min-w-[960px]" : "min-w-[640px]")
        }
      >
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  right,
  nav,
  col,
}: {
  children: React.ReactNode;
  right?: boolean;
  /** Pass both to make the column sortable: the header becomes a link. */
  nav?: TableNav;
  col?: string;
}) {
  const sorted = nav && col ? nav.sortedBy(col) : null;
  return (
    <th
      aria-sort={
        sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined
      }
      className={`border-b border-[var(--admin-border)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)] ${
        right ? "text-right" : "text-left"
      }`}
    >
      {nav && col ? (
        <Link
          href={nav.sortHref(col)}
          scroll={false}
          className={`inline-flex items-center gap-1 hover:text-[var(--admin-text)] ${
            sorted ? "text-[var(--admin-text)]" : ""
          }`}
        >
          {children}
          {sorted === "asc" ? (
            <ArrowUp size={12} />
          ) : sorted === "desc" ? (
            <ArrowDown size={12} />
          ) : (
            <ArrowDown size={12} className="opacity-30" />
          )}
        </Link>
      ) : (
        children
      )}
    </th>
  );
}

export function Td({
  children,
  right,
  className,
}: {
  children: React.ReactNode;
  right?: boolean;
  className?: string;
}) {
  return (
    <td
      className={`border-b border-[var(--admin-border)] px-4 py-3 align-middle text-[var(--admin-text)] ${
        right ? "text-right" : ""
      } ${className ?? ""}`}
    >
      {children}
    </td>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-10 text-center text-sm text-[var(--admin-muted)]">
      {children}
    </div>
  );
}

// No text colour here: the current page sets its own, and two text-*
// utilities on one element are resolved by stylesheet order rather than by the
// order they are written in — which is how the current page number ended up
// painted in its own background colour.
const pageLinkBase =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-[var(--admin-border)] px-2 text-sm font-semibold transition-colors";
const pageLinkCls = `${pageLinkBase} text-[var(--admin-text)] hover:bg-[var(--admin-hover)]`;
const currentPageCls = `${pageLinkBase} bg-[var(--admin-text)] text-[var(--admin-panel)]`;

/**
 * What is on screen, how many rows a page holds, and the way to the rest.
 *
 * The count comes from the same query as the rows, so "1-25 of 312" is the
 * real total rather than however many were loaded.
 */
export function Pager({
  nav,
  total,
  noun = "rows",
}: {
  nav: TableNav;
  total: number;
  /** Plural noun for the count line, e.g. "sales". */
  noun?: string;
}) {
  const { page, perPage } = nav.params;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const from = total === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  const n = (x: number) => x.toLocaleString("en-IN");

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--admin-muted)]">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {total === 0 ? `No ${noun}` : `${n(from)}-${n(to)} of ${n(total)} ${noun}`}
        </span>
        {total > PAGE_SIZES[0] && (
          <span className="flex items-center gap-1">
            <span className="text-xs uppercase tracking-wide">Per page</span>
            {PAGE_SIZES.map((size) => (
              <Link
                key={size}
                href={nav.perPageHref(size)}
                scroll={false}
                className={`rounded-md px-1.5 py-0.5 font-semibold transition-colors hover:bg-[var(--admin-hover)] ${
                  size === perPage ? "text-[var(--admin-text)] underline" : ""
                }`}
              >
                {size}
              </Link>
            ))}
          </span>
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-1">
          {page > 1 && (
            <Link
              href={nav.pageHref(page - 1)}
              scroll={false}
              aria-label="Previous page"
              className={pageLinkCls}
            >
              <ChevronLeft size={15} />
            </Link>
          )}
          {pageWindow(page, pages).map((num, i) =>
            num === null ? (
              <span key={`gap-${i}`} className="px-1">
                …
              </span>
            ) : (
              <Link
                key={num}
                href={nav.pageHref(num)}
                scroll={false}
                aria-current={num === page ? "page" : undefined}
                className={num === page ? currentPageCls : pageLinkCls}
              >
                {num}
              </Link>
            )
          )}
          {page < pages && (
            <Link
              href={nav.pageHref(page + 1)}
              scroll={false}
              aria-label="Next page"
              className={pageLinkCls}
            >
              <ChevronRight size={15} />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
