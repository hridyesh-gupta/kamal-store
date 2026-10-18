import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { prisma } from "./prisma";

// Minimal single-admin auth.
//
// Sessions are stored server-side, one row per signed-in device. The cookie
// carries "<session id>.<secret>" and only a SHA-256 of the secret is kept, so
// a database leak does not hand over live logins. Storing them is what makes
// revoking a single device possible — a self-contained signed token has
// nothing to delete, so the only way to end one early is to change the
// password and drop every device at once.
//
// Multi-user auth (NextAuth) replaces this in the platform phase.
export const ADMIN_COOKIE = "admin_session";

/** How long a login lasts. The cookie's Max-Age is set to match. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** lastSeenAt is only rewritten this often, so browsing isn't a write per page. */
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

/**
 * Read a secret from the environment, refusing to fall back to a default.
 *
 * These used to default to "dev-insecure-change-me" and "admin", which meant a
 * deploy that forgot an env var booted wide open. Failing loudly is the safer
 * outcome: the storefront keeps serving, and only the admin panel refuses to
 * work until the variable is set.
 *
 * The lookup is lazy on purpose. Callers run after `cookies()`, so `next build`
 * bails out to dynamic rendering before ever reaching this and the production
 * image still builds without secrets present.
 */
export function requiredSecret(name: string): string {
  const value = process.env[name];
  if (value) return value;
  throw new Error(
    `${name} is not set. Refusing to authenticate with an insecure default. ` +
      `Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  );
}

function sessionSecret(): string {
  return requiredSecret("SESSION_SECRET");
}

function adminPassword(): string {
  return requiredSecret("ADMIN_PASSWORD");
}

/**
 * Compare two strings in constant time, without leaking their lengths. Hashing
 * first gives both sides a fixed width, so `timingSafeEqual` never has to be
 * short-circuited on a length mismatch.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function checkPassword(pw: string): boolean {
  return safeEqual(pw, adminPassword());
}

function hashToken(secret: string): string {
  return crypto.createHash("sha256").update(secret).digest("hex");
}

/**
 * Fingerprint of the current auth configuration, without containing the
 * password itself. Sessions and pending-2FA tokens both carry it, so changing
 * ADMIN_PASSWORD or rotating SESSION_SECRET invalidates everything issued
 * under the old values.
 */
function passwordFingerprint(): string {
  return crypto
    .createHmac("sha256", sessionSecret())
    .update("pw:" + adminPassword())
    .digest("base64url");
}

// ---- Sessions -------------------------------------------------------------

/**
 * Create a session row and return the cookie value for it. The secret half is
 * returned to the caller and never stored, so it exists only in the cookie.
 */
export async function createSession(meta: {
  ip: string;
  userAgent: string;
}): Promise<string> {
  const secret = crypto.randomBytes(32).toString("base64url");
  const session = await prisma.adminSession.create({
    data: {
      tokenHash: hashToken(secret),
      authFingerprint: passwordFingerprint(),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      ip: meta.ip.slice(0, 64),
      userAgent: meta.userAgent.slice(0, 300),
    },
  });
  return `${session.id}.${secret}`;
}

/** The live session this request belongs to, or null. */
export async function currentSession() {
  const store = await cookies();
  const raw = store.get(ADMIN_COOKIE)?.value;
  if (!raw) return null;

  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const id = raw.slice(0, dot);
  const secret = raw.slice(dot + 1);
  if (!secret) return null;

  const session = await prisma.adminSession.findUnique({ where: { id } });
  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  if (!safeEqual(hashToken(secret), session.tokenHash)) return null;

  // Changing ADMIN_PASSWORD or rotating SESSION_SECRET moves this fingerprint,
  // which drops every session created under the old one. Someone changing
  // their password after a suspected leak expects exactly that; without it the
  // leaked-cookie holder would simply stay signed in.
  if (!safeEqual(session.authFingerprint, passwordFingerprint())) return null;

  // Keep "last active" roughly current without writing on every page view.
  if (Date.now() - session.lastSeenAt.getTime() > LAST_SEEN_THROTTLE_MS) {
    try {
      const h = await headers();
      await prisma.adminSession.update({
        where: { id: session.id },
        data: {
          lastSeenAt: new Date(),
          userAgent: (h.get("user-agent") ?? session.userAgent).slice(0, 300),
        },
      });
    } catch {
      // A failed heartbeat must never sign anyone out.
    }
  }

  return session;
}

export async function isAdmin(): Promise<boolean> {
  try {
    return (await currentSession()) !== null;
  } catch {
    // Missing SESSION_SECRET or an unreachable database — treat as "not logged
    // in" rather than crashing every admin page.
    return false;
  }
}

/** Redirects to the login page when not authenticated. Use in admin pages. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

// ---- Half-finished logins (password accepted, 2FA still owed) -------------

/**
 * Cookie holding proof that the password step passed, while the second factor
 * is still outstanding. It exists so the code step does not have to re-post the
 * password, and it is deliberately short-lived: someone who walks away from a
 * half-finished login leaves nothing useful behind.
 *
 * This one stays a signed stateless token rather than a row — it lives for five
 * minutes and never needs revoking, so a database write would buy nothing.
 */
export const PENDING_COOKIE = "admin_pending_2fa";
export const PENDING_TTL_MS = 5 * 60 * 1000;

function sign(body: string): string {
  return crypto
    .createHmac("sha256", sessionSecret())
    .update(body + "." + passwordFingerprint())
    .digest("base64url");
}

export function createPendingToken(ttlMs: number = PENDING_TTL_MS): string {
  const nonce = crypto.randomBytes(16).toString("base64url");
  const issuedAt = Date.now();
  const expiresAt = issuedAt + ttlMs;
  const body = `p1.${nonce}.${issuedAt}.${expiresAt}`;
  return `${body}.${sign(body)}`;
}

export function verifyPendingToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "p1") return false;

  const [, nonce, issuedAt, expiresAt, mac] = parts;
  const exp = Number(expiresAt);
  if (!Number.isFinite(exp) || Date.now() >= exp) return false;

  return safeEqual(mac, sign(`p1.${nonce}.${issuedAt}.${expiresAt}`));
}
