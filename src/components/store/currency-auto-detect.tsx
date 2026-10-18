"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { setCurrencyAction } from "@/app/actions/currency-actions";

// Fills the gap when the host sends no country header: guesses the currency
// from the browser's IANA timezone (India → INR, everywhere else → USD) and
// persists
// the choice in the `currency` cookie (which the server reads on later visits
// and the checkout uses to route the payment provider). Uses the browser's
// IANA timezone — no external geo service, works on Cloud Run.
export function CurrencyAutoDetect({ stale = false }: { stale?: boolean }) {
  const router = useRouter();

  useEffect(() => {
    const hasPref = document.cookie
      .split("; ")
      .some((c) => c.startsWith("currency="));
    // `stale` means the server decided the stored answer predates the last
    // settings change, so it re-detects even though a cookie is present.
    if (hasPref && !stale) return;

    let tz = "";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      // Can't detect — leave the server default (INR) in place.
      return;
    }
    if (!tz) return;

    const currency = /Asia\/(Kolkata|Calcutta)/i.test(tz) ? "inr" : "usd";
    setCurrencyAction(currency).then(() => router.refresh());
  }, [router, stale]);

  return null;
}
