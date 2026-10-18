"use server";

import { cookies } from "next/headers";
import { CURRENCY_COOKIE, CURRENCY_SET_AT } from "@/lib/currency";

// Persists the currency the browser detected. Setting a cookie in a Server
// Action re-renders the current route so prices update immediately.
//
// The timestamp alongside it is what lets the server tell a fresh detection
// from one made before the admin last changed the store's currency mode — a
// stale one is ignored and the client is asked to detect again, so flipping
// the store to "auto" reaches people who have already visited.
export async function setCurrencyAction(currency: "inr" | "usd") {
  const cookieStore = await cookies();
  const opts = {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax" as const,
  };
  cookieStore.set(CURRENCY_COOKIE, currency, opts);
  cookieStore.set(CURRENCY_SET_AT, String(Date.now()), opts);
}
