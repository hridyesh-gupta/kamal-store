"use client";

import { useEffect } from "react";
import { recordVisit } from "@/app/actions/analytics-actions";

// Fires once per mount to record a view. Generates a stable per-browser
// visitor id in localStorage so we can distinguish views from unique visitors.
export function VisitBeacon({
  path,
  productId,
}: {
  path: string;
  productId?: string;
}) {
  useEffect(() => {
    let vid: string;
    try {
      vid = localStorage.getItem("vid") ?? "";
      if (!vid) {
        vid = crypto.randomUUID();
        localStorage.setItem("vid", vid);
      }
    } catch {
      vid = crypto.randomUUID();
    }
    recordVisit({
      path,
      productId: productId ?? null,
      visitorId: vid,
      referrer: document.referrer,
    }).catch(() => {});
  }, [path, productId]);

  return null;
}
