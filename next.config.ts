import type { NextConfig } from "next";

/**
 * Headers every response gets, API routes and static files included. The
 * Content-Security-Policy is not here: it needs a new nonce per request, so it
 * is set in src/proxy.ts.
 */
const securityHeaders = [
  // Never guess a type: an uploaded file served as text/plain stays text.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Purchase and unsubscribe URLs carry secret tokens. Other sites get the
  // origin at most, never the path.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The CSP's frame-ancestors does this for current browsers; this is for the
  // rest. Nothing of this store is meant to be framed by anyone.
  { key: "X-Frame-Options", value: "DENY" },
  // Only what nothing here uses. Razorpay's payment frame asks for camera,
  // payment, OTP autofill and passkeys, so none of those are switched off.
  { key: "Permissions-Policy", value: "microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }]
    : []),
];

const nextConfig: NextConfig = {
  // Don't advertise the framework to scanners.
  poweredByHeader: false,

  // Keep the Prisma client and the Postgres driver out of the bundler so
  // they load as normal Node modules on the server.
  serverExternalPackages: [
    "@prisma/client",
    "@prisma/adapter-pg",
    "pg",
  ],

  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
