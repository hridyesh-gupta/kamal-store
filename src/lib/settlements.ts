import { isRazorpayConfigured } from "./razorpay";

/**
 * Razorpay Settlements API — what actually reached the bank, as opposed to what
 * buyers were charged. Two endpoints, both Basic-authed with the same key pair
 * the checkout uses:
 *
 *   GET /v1/settlements                 — one row per bank transfer
 *   GET /v1/settlements/recon/combined  — the transactions inside those
 *                                         transfers, with fee and tax split out
 *
 * Amounts are in minor units (paise). The settlement entity carries no currency
 * field: Razorpay India settles in INR, including for payments taken in USD.
 *
 * Available in India, Malaysia and Singapore only.
 */

const API = "https://api.razorpay.com/v1";
const TIMEOUT_MS = 15_000;

export type Settlement = {
  id: string;
  amount: number;
  status: string; // "created" | "processed" | "failed"
  fees: number;
  tax: number;
  utr: string;
  created_at: number; // unix seconds
};

export type ReconItem = {
  entity_id: string;
  /** "payment" | "refund" | "transfer" | "adjustment" | "dispute" | ... */
  type: string;
  debit: number;
  /** What this row adds to a settlement: `amount` − `fee`. */
  credit: number;
  amount: number;
  currency: string;
  /** Razorpay's whole cut for this transaction, GST included. */
  fee: number;
  /** The GST portion of `fee` — not an additional deduction. */
  tax: number;
  on_hold: boolean;
  settled: boolean;
  created_at: number;
  settled_at: number | null;
  settlement_id: string | null;
  settlement_utr: string | null;
  order_id: string | null;
  order_receipt: string | null;
  method: string | null;
  description: string | null;
};

export type ApiResult<T> =
  | { ok: true; items: T[] }
  | { ok: false; error: string };

function authHeader(): string {
  const pair = `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`;
  return `Basic ${Buffer.from(pair).toString("base64")}`;
}

/**
 * One authenticated GET, translated into a result the page can render. Nothing
 * here throws: a payouts screen that 500s tells the seller less than one that
 * says which credential Razorpay rejected.
 */
async function get<T>(path: string, params: Record<string, string | number>) {
  if (!isRazorpayConfigured()) {
    return { ok: false as const, error: "Razorpay isn't configured." };
  }
  const query = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  );
  try {
    const res = await fetch(`${API}${path}?${query}`, {
      headers: { Authorization: authHeader() },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false as const,
        error:
          "Razorpay rejected the API keys. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
      };
    }
    if (res.status === 400) {
      // Razorpay uses 400 for "this account has no settlements API access"
      // as well as for bad parameters, so pass its own wording through.
      const body = (await res.json().catch(() => ({}))) as {
        error?: { description?: string };
      };
      return {
        ok: false as const,
        error:
          body.error?.description ??
          "Razorpay rejected the request (HTTP 400).",
      };
    }
    if (!res.ok) {
      return {
        ok: false as const,
        error: `Razorpay returned HTTP ${res.status}.`,
      };
    }
    const body = (await res.json()) as { items?: T[] };
    return { ok: true as const, items: body.items ?? [] };
  } catch {
    return {
      ok: false as const,
      error: "Couldn't reach the Razorpay API (network error or timeout).",
    };
  }
}

/** Bank transfers in a window. `from`/`to` are unix seconds. */
export async function fetchSettlements(opts: {
  from?: number;
  to?: number;
  count?: number;
}): Promise<ApiResult<Settlement>> {
  const params: Record<string, string | number> = {
    count: Math.min(opts.count ?? 100, 100),
  };
  if (opts.from != null) params.from = opts.from;
  if (opts.to != null) params.to = opts.to;
  return get<Settlement>("/settlements", params);
}

/**
 * The transactions behind a month's settlements, paged out in full. The report
 * is per-transaction, so a busy month runs past one page — and a partial fee
 * total would be worse than no fee total.
 */
export async function fetchRecon(opts: {
  year: number;
  month: number;
  maxPages?: number;
}): Promise<ApiResult<ReconItem>> {
  const pageSize = 1000;
  const maxPages = opts.maxPages ?? 5;
  const all: ReconItem[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    const result = await get<ReconItem>("/settlements/recon/combined", {
      year: opts.year,
      month: String(opts.month).padStart(2, "0"),
      count: pageSize,
      skip: page * pageSize,
    });
    if (!result.ok) return result;
    all.push(...result.items);
    if (result.items.length < pageSize) break;
  }
  return { ok: true, items: all };
}

export type ReconTotals = {
  /** Gross charged to buyers, before Razorpay takes anything. */
  gross: number;
  /**
   * The whole deduction Razorpay takes, GST included. Verified against live
   * recon rows: a ₹2,405 payment with fee 8513 and tax 1298 credits 231987 —
   * i.e. credit = amount − fee, and `tax` is the GST *inside* `fee`, not an
   * extra charge on top of it. Adding the two would overstate the cost.
   */
  fee: number;
  /** The GST portion of `fee`. Already counted in it. */
  tax: number;
  /** Money in: what Razorpay credited towards a settlement. */
  credit: number;
  /** Money out: refunds, chargebacks and adjustments. */
  debit: number;
  /** credit − debit: what these transactions are worth to you. */
  net: number;
  settledCount: number;
  unsettledCount: number;
  /** Credit on rows Razorpay hasn't settled yet. */
  unsettledCredit: number;
};

export function totalRecon(items: ReconItem[]): ReconTotals {
  const totals: ReconTotals = {
    gross: 0,
    fee: 0,
    tax: 0,
    credit: 0,
    debit: 0,
    net: 0,
    settledCount: 0,
    unsettledCount: 0,
    unsettledCredit: 0,
  };
  for (const item of items) {
    // A refund's `amount` is money leaving, so it doesn't belong in gross
    // takings — only credited rows do.
    if (item.credit > 0) totals.gross += item.amount;
    totals.fee += item.fee;
    totals.tax += item.tax;
    totals.credit += item.credit;
    totals.debit += item.debit;
    if (item.settled) {
      totals.settledCount += 1;
    } else {
      totals.unsettledCount += 1;
      totals.unsettledCredit += item.credit;
    }
  }
  totals.net = totals.credit - totals.debit;
  return totals;
}
