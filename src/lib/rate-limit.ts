import { headers } from "next/headers";

// In-process fixed-window rate limiting.
//
// Deliberately dependency-free: the store runs as a single Cloud Run service,
// and an in-memory counter stops the abuse that actually happens (one script
// hammering one endpoint) without adding Redis to the deployment. The limits
// are therefore PER INSTANCE — if Cloud Run scales to N containers the
// effective ceiling is N x limit. That is fine for opportunistic abuse; swap
// `hit`/`peek` for a shared store (Upstash, Redis) if the store ever needs
// limits that hold exactly across instances.

type Window = { count: number; resetAt: number };

export type Limit = { limit: number; windowMs: number };

const windows = new Map<string, Window>();

const SWEEP_INTERVAL_MS = 60_000;
let lastSweep = 0;

/** Drop elapsed windows so a flood of unique keys can't grow the map forever. */
function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, w] of windows) {
    if (w.resetAt <= now) windows.delete(key);
  }
}

export type RateLimitResult = {
  ok: boolean;
  /** Seconds until the window resets. 0 when the request is allowed. */
  retryAfter: number;
};

const allowed: RateLimitResult = { ok: true, retryAfter: 0 };

function blocked(resetAt: number, now: number): RateLimitResult {
  return { ok: false, retryAfter: Math.max(1, Math.ceil((resetAt - now) / 1000)) };
}

/** Is `key` currently over its limit? Does not count the request. */
export function peek(key: string, { limit }: Limit): RateLimitResult {
  const now = Date.now();
  sweep(now);
  const w = windows.get(key);
  if (!w || w.resetAt <= now) return allowed;
  return w.count >= limit ? blocked(w.resetAt, now) : allowed;
}

/** Count one request against `key` and report whether it was within the limit. */
export function hit(key: string, { limit, windowMs }: Limit): RateLimitResult {
  const now = Date.now();
  sweep(now);
  const w = windows.get(key);
  if (!w || w.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return allowed;
  }
  w.count += 1;
  return w.count > limit ? blocked(w.resetAt, now) : allowed;
}

/** Clear a key's window — used to forgive attempts after a genuine success. */
export function reset(key: string) {
  windows.delete(key);
}

/** True when every limit passes; counts a hit against each one that is checked. */
export function hitAll(
  entries: Array<{ key: string; limit: Limit }>
): RateLimitResult {
  let worst: RateLimitResult = allowed;
  for (const e of entries) {
    const r = hit(e.key, e.limit);
    if (!r.ok && r.retryAfter > worst.retryAfter) worst = r;
  }
  return worst;
}

// How many trailing X-Forwarded-For entries are appended by infrastructure we
// trust (Cloud Run adds the load-balancer hop). Anything a client sends itself
// lands to the LEFT of those, so counting from the right is what makes the key
// unspoofable. Override with RATE_LIMIT_TRUSTED_HOPS if the app moves behind a
// different number of proxies.
function trustedHops(): number {
  const n = Number(process.env.RATE_LIMIT_TRUSTED_HOPS ?? "1");
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 1;
}

/**
 * Best-effort client IP for keying limits. Never throws, and falls back to a
 * shared "unknown" bucket rather than letting a header-less request through
 * unlimited.
 */
export async function clientIp(): Promise<string> {
  try {
    const h = await headers();
    const xff = h.get("x-forwarded-for");
    if (xff) {
      const parts = xff
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        const i = Math.max(0, parts.length - 1 - trustedHops());
        return parts[i] ?? parts[0]!;
      }
    }
    return h.get("x-real-ip")?.trim() || "unknown";
  } catch {
    return "unknown";
  }
}

/** Human-readable wait, for messages shown to real people who got caught. */
export function waitMessage(retryAfter: number): string {
  if (retryAfter <= 90) return `${retryAfter} second${retryAfter === 1 ? "" : "s"}`;
  const mins = Math.ceil(retryAfter / 60);
  return `${mins} minute${mins === 1 ? "" : "s"}`;
}

// ---- Limits, in one place so they are easy to tune -------------------------

export const LIMITS = {
  /** Failed admin logins, per IP. Successful logins clear the counter. */
  loginPerIp: { limit: 5, windowMs: 15 * 60_000 },
  /**
   * Failed admin logins across every IP. This store has exactly one admin, so
   * a global ceiling is generous for them and still throttles a brute force
   * spread over many addresses.
   */
  loginGlobal: { limit: 20, windowMs: 15 * 60_000 },
  /**
   * Wrong 2FA codes. A 6-digit code is only a million possibilities, so an
   * unlimited code field would undo the whole second factor — someone holding
   * a leaked password could simply grind it. Both buckets apply, and the
   * global one means spreading the attempt across many IPs doesn't help.
   */
  totpPerIp: { limit: 5, windowMs: 15 * 60_000 },
  totpGlobal: { limit: 20, windowMs: 15 * 60_000 },
  /** Discount-code previews per IP — enough to fix a typo, not to run a dictionary. */
  discountPerIp: { limit: 20, windowMs: 5 * 60_000 },
  /** Newsletter signups per IP. Both apply, so one address can't drain the mail quota. */
  subscribePerIpHour: { limit: 5, windowMs: 60 * 60_000 },
  subscribePerIpDay: { limit: 15, windowMs: 24 * 60 * 60_000 },
  /** Order creation per IP — well above a real buyer retrying a failed payment. */
  checkoutPerIp: { limit: 15, windowMs: 60 * 60_000 },
  /** Buyer reviews per IP. Already gated by a download token; this caps rewrites. */
  reviewPerIp: { limit: 10, windowMs: 60 * 60_000 },
  /** Analytics writes per IP. Far above real browsing, far below a write flood. */
  visitPerIp: { limit: 60, windowMs: 60_000 },
} satisfies Record<string, Limit>;
