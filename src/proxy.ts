import { NextResponse, type NextRequest } from "next/server";

/**
 * Content Security Policy, with a fresh nonce per request.
 *
 * This is the backstop behind the sanitiser and React's escaping: if markup
 * ever does reach a page — a sanitiser bug, a hijacked admin account writing a
 * product description — the browser still refuses to run it. Inline scripts
 * need this request's nonce, which Next.js reads back out of the request header
 * below and puts on its own; inline event handlers and javascript: URLs never
 * run at all. Script files load only from this origin, which serves nothing
 * anyone uploads (uploads live on R2), and from Razorpay.
 *
 * Deliberately not `'strict-dynamic'`. Under it, a script file needs the nonce
 * too, and Next.js 16.2 renders the chunks of loading.tsx, error.tsx and
 * not-found.tsx without one (create-component-styles-and-scripts.js never
 * passes it), so those boundaries were blocked on every page.
 *
 * Every page is already dynamically rendered (the root layout is
 * force-dynamic), so a per-request nonce costs no static optimisation.
 *
 * Styles stay `'unsafe-inline'`: React writes `style="..."` attributes into the
 * server HTML and Razorpay injects its own, and a nonce cannot cover attributes.
 * Injected CSS can restyle a page but cannot run code.
 */

/** Razorpay's checkout, its payment iframe, its CDN and its telemetry. */
const RAZORPAY = "https://*.razorpay.com";

function policy(nonce: string): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    `default-src 'self'`,
    // React's dev build uses eval to rebuild server error stacks.
    `script-src 'self' 'nonce-${nonce}' ${RAZORPAY}${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'`,
    // Product, review and brand images can be any https URL the admin pastes;
    // blob: is the crop preview, data: the tiny inline placeholders.
    `img-src 'self' data: blob: https:`,
    `font-src 'self' data:`,
    `connect-src 'self' ${RAZORPAY}${dev ? " ws: wss:" : ""}`,
    `frame-src ${RAZORPAY}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self' ${RAZORPAY}`,
    `frame-ancestors 'none'`,
    ...(dev ? [] : [`upgrade-insecure-requests`]),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = policy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Documents only. API routes answer with JSON, redirects and files, and
      // static assets carry no markup a policy could protect.
      source:
        "/((?!api/|_next/static|_next/image|favicon.ico|icon.png|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
