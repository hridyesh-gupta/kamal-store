// Paging and sorting for the admin tables, read from the URL.
//
// Server-side on purpose: the reports used to load every row and hand the lot
// to the browser, so the screens got slower with every sale. The page and sort
// live in the query string, which keeps every view linkable and the back
// button honest, and lets two tables share one screen through `prefix`.

export type SortDir = "asc" | "desc";

/** The sortable columns of one table: key to the direction it starts in. */
export type SortSpec = Record<string, SortDir>;

export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PER_PAGE = 25;

export type TableParams = {
  /** 1-based. */
  page: number;
  perPage: number;
  sort: string;
  dir: SortDir;
  /** Rows to skip for this page, for a Prisma query. */
  skip: number;
  /** Rows to take, i.e. perPage. */
  take: number;
};

export type TableNav = {
  params: TableParams;
  /** Sorting link for a column: flips the direction when already sorted by it. */
  sortHref(col: string): string;
  pageHref(page: number): string;
  perPageHref(per: number): string;
  /** The direction this column is sorted in, or null when it is not. */
  sortedBy(col: string): SortDir | null;
};

function one(sp: SearchParams, key: string): string | undefined {
  const value = sp[key];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Build the nav object a table needs: its current page and sort, and the links
 * that change them while carrying every other query parameter along (the
 * status filter on Sales, the currency on Revenue, the tab on Emails).
 */
export function tableNav({
  basePath,
  searchParams,
  sorts,
  defaultSort,
  prefix = "",
}: {
  basePath: string;
  searchParams: SearchParams;
  sorts: SortSpec;
  defaultSort: string;
  /** Set when a screen has two tables, e.g. "files" gives ?filespage=2. */
  prefix?: string;
}): TableNav {
  const key = {
    page: `${prefix}page`,
    per: `${prefix}per`,
    sort: `${prefix}sort`,
    dir: `${prefix}dir`,
  };

  const rawPage = parseInt(one(searchParams, key.page) ?? "", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawPer = parseInt(one(searchParams, key.per) ?? "", 10);
  const perPage = (PAGE_SIZES as readonly number[]).includes(rawPer)
    ? rawPer
    : DEFAULT_PER_PAGE;

  const rawSort = one(searchParams, key.sort) ?? "";
  // Own keys only: `in` also accepts "constructor" and "toString", which would
  // reach Prisma's orderBy as a column name.
  const sort = Object.hasOwn(sorts, rawSort) ? rawSort : defaultSort;

  const rawDir = one(searchParams, key.dir);
  const dir: SortDir =
    rawDir === "asc" || rawDir === "desc" ? rawDir : (sorts[sort] ?? "desc");

  const params: TableParams = {
    page,
    perPage,
    sort,
    dir,
    skip: (page - 1) * perPage,
    take: perPage,
  };

  const href = (changes: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) {
      const value = Array.isArray(v) ? v[0] : v;
      if (value != null) q.set(k, value);
    }
    for (const [k, v] of Object.entries(changes)) {
      if (v == null) q.delete(k);
      else q.set(k, v);
    }
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return {
    params,
    sortedBy: (col) => (col === sort ? dir : null),
    // Re-sorting starts at page 1: page 4 of the old order is meaningless.
    sortHref: (col) =>
      href({
        [key.sort]: col,
        [key.dir]:
          col === sort ? (dir === "asc" ? "desc" : "asc") : (sorts[col] ?? "desc"),
        [key.page]: undefined,
      }),
    pageHref: (n) => href({ [key.page]: n <= 1 ? undefined : String(n) }),
    perPageHref: (n) =>
      href({
        [key.per]: n === DEFAULT_PER_PAGE ? undefined : String(n),
        [key.page]: undefined,
      }),
  };
}

/**
 * The page numbers to show: always the first and last, and a window around the
 * current one. `null` is a gap.
 */
export function pageWindow(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: (number | null)[] = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(pages - 1, page + 1);
  if (from > 2) out.push(null);
  for (let n = from; n <= to; n++) out.push(n);
  if (to < pages - 1) out.push(null);
  out.push(pages);
  return out;
}
