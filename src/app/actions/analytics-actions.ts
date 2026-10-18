"use server";

import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { LIMITS, clientIp, hit } from "@/lib/rate-limit";

// Records a page/product view. Visitor identity is a client-generated id from
// localStorage (passed in), which is stable across the preview iframe and in
// production without relying on cookies. Best-effort: never throws to the UI.
export async function recordVisit(input: {
  path: string;
  productId?: string | null;
  visitorId: string;
  referrer?: string;
}) {
  try {
    if (!input.visitorId) return;

    // Unauthenticated, and every call writes a Visit row. visitorId comes from
    // the browser so an abuser can churn it freely — the IP is what has to be
    // capped. The ceiling sits far above real browsing and far below the write
    // flood that would fill the database and poison the analytics.
    if (!hit(`visit:${await clientIp()}`, LIMITS.visitPerIp).ok) return;

    const h = await headers();
    const country = (
      h.get("cf-ipcountry") ||
      h.get("x-vercel-ip-country") ||
      ""
    ).toUpperCase();
    const userAgent = h.get("user-agent") || "";
    await prisma.visit.create({
      data: {
        path: input.path.slice(0, 300),
        productId: input.productId || null,
        visitorId: input.visitorId.slice(0, 64),
        referrer: (input.referrer || "").slice(0, 300),
        country: country.slice(0, 4),
        userAgent: userAgent.slice(0, 300),
      },
    });
  } catch {
    // Analytics must never break a page render.
  }
}
