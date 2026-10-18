import { cookies, headers } from "next/headers";
import type { Currency } from "./constants";
import { getSettings } from "./settings";

/**
 * Resolves the currency for the current request.
 *
 * Order, and why:
 *   1. The admin's forced mode ("Always INR" / "Always USD"). Always wins.
 *   2. In auto mode, the visitor's country from the edge. This beats the
 *      cookie deliberately — see below.
 *   3. The cookie, which only exists because the country header is absent on
 *      some hosts and the client fills it in from the browser's timezone.
 *   4. INR.
 *
 * The cookie used to be read first, and that made "auto" a lie for anyone who
 * had already visited: their currency was pinned to a timezone guess made on
 * their very first request, so switching the store to auto changed nothing for
 * every existing visitor. The country is the thing auto mode is *about*, so it
 * is consulted first, and a cookie written before the last settings change is
 * ignored outright — an admin flipping the mode has to be able to re-decide
 * for people who have been here before.
 *
 * This is also the signal the checkout uses to route Indian buyers to Razorpay
 * and everyone else to the Dodo merchant-of-record.
 */
export async function getCurrency(): Promise<Currency> {
  const settings = await getSettings();
  if (settings.currencyMode === "inr") return "INR";
  if (settings.currencyMode === "usd") return "USD";

  const h = await headers();
  // Works on both hosts: Cloudflare sets cf-ipcountry, Vercel x-vercel-ip-country.
  const country = (
    h.get("cf-ipcountry") ||
    h.get("x-vercel-ip-country") ||
    ""
  ).toUpperCase();
  if (country) return country === "IN" ? "INR" : "USD";

  // No country header (localhost, or a host that doesn't add one). Fall back
  // to what the browser worked out from its timezone — unless that was decided
  // before the admin last touched the settings, in which case it is stale and
  // the client is asked to work it out again.
  const cookieStore = await cookies();
  if (!isStale(cookieStore.get(CURRENCY_SET_AT)?.value, settings.updatedAt)) {
    const pref = cookieStore.get(CURRENCY_COOKIE)?.value;
    if (pref === "usd") return "USD";
    if (pref === "inr") return "INR";
  }
  return "INR";
}

/** The cookie carrying the visitor's detected currency. */
export const CURRENCY_COOKIE = "currency";
/** When that detection happened, so a settings change can invalidate it. */
export const CURRENCY_SET_AT = "currency_at";

/** True when the stored preference predates the store's current settings. */
export function isStale(
  setAt: string | undefined,
  settingsUpdatedAt: Date
): boolean {
  if (!setAt) return true;
  const at = Number(setAt);
  return !Number.isFinite(at) || at < settingsUpdatedAt.getTime();
}

/** Country → provider, used later by checkout. Exposed here for one source of truth. */
export function providerForCountry(country: string): "razorpay" | "dodo" {
  return country.toUpperCase() === "IN" ? "razorpay" : "dodo";
}
