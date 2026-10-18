"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_COOKIE,
  PENDING_COOKIE,
  PENDING_TTL_MS,
  SESSION_TTL_MS,
  checkPassword,
  createPendingToken,
  createSession,
  currentSession,
  verifyPendingToken,
} from "@/lib/auth";
import {
  LIMITS,
  clientIp,
  hit,
  peek,
  reset,
  waitMessage,
} from "@/lib/rate-limit";
import {
  checkTotpCode,
  getTotpState,
  recordLogin,
  revokeSession,
  totpRequired,
} from "@/lib/admin-security";
import { getSettings } from "@/lib/settings";

/** `stage: "totp"` means the password was right and a code is still owed. */
export type LoginState = { error?: string; stage?: "password" | "totp" };

const cookieBase = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

async function startSession() {
  const h = await headers();
  const token = await createSession({
    ip: await clientIp(),
    userAgent: h.get("user-agent") ?? "",
  });
  const store = await cookies();
  store.set(ADMIN_COOKIE, token, {
    ...cookieBase,
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  store.delete(PENDING_COOKIE);
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const pw = String(formData.get("password") ?? "");

  // Two buckets: one per IP, one across every IP. The global one matters
  // because this store has a single admin — a brute force spread over many
  // addresses would slip past a per-IP limit alone.
  const ipKey = `login:${await clientIp()}`;
  const globalKey = "login:global";

  // Peek rather than count, so a locked-out attacker's window still expires
  // instead of being pushed back by their own retries.
  const ipCheck = peek(ipKey, LIMITS.loginPerIp);
  const globalCheck = peek(globalKey, LIMITS.loginGlobal);
  const wait = Math.max(
    ipCheck.ok ? 0 : ipCheck.retryAfter,
    globalCheck.ok ? 0 : globalCheck.retryAfter
  );
  if (wait > 0) {
    await recordLogin({ success: false, stage: "rate-limited" });
    return { error: `Too many attempts. Try again in ${waitMessage(wait)}.` };
  }

  let correct = false;
  try {
    correct = checkPassword(pw);
  } catch (e) {
    // ADMIN_PASSWORD / SESSION_SECRET missing — a config fault, not a bad guess.
    console.error("admin login misconfigured", e);
    return { error: "Login is not configured on this server." };
  }

  if (!correct) {
    hit(ipKey, LIMITS.loginPerIp);
    hit(globalKey, LIMITS.loginGlobal);
    await recordLogin({ success: false, stage: "password" });
    return { error: "Incorrect password." };
  }

  // The password was right, so clear the counters — the admin is never locked
  // out by someone else's failed attempts.
  reset(ipKey);
  reset(globalKey);

  // Enrolled but the seed can no longer be decrypted (SESSION_SECRET rotated).
  // Fail closed: silently skipping the second factor would be a downgrade.
  const settings = await getSettings();
  const state = await getTotpState(settings.storeName || "Creator Store");
  if (state.status === "unreadable") {
    await recordLogin({ success: false, stage: "totp" });
    return {
      error:
        "Two-factor authentication can't be read on this server — SESSION_SECRET changed since it was set up. Remove the AdminTotp row from the database to reset it, then set 2FA up again.",
    };
  }

  if (await totpRequired()) {
    const store = await cookies();
    store.set(PENDING_COOKIE, createPendingToken(), {
      ...cookieBase,
      maxAge: Math.floor(PENDING_TTL_MS / 1000),
    });
    return { stage: "totp" };
  }

  await startSession();
  await recordLogin({ success: true, stage: "password" });
  redirect("/admin");
}

/** Second step: the 6-digit code, once `loginAction` has accepted the password. */
export async function verifyTotpAction(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const store = await cookies();
  const pending = store.get(PENDING_COOKIE)?.value;
  if (!pending || !verifyPendingToken(pending)) {
    store.delete(PENDING_COOKIE);
    return { error: "That took too long. Enter your password again." };
  }

  const ipKey = `totp:${await clientIp()}`;
  const globalKey = "totp:global";
  const ipCheck = peek(ipKey, LIMITS.totpPerIp);
  const globalCheck = peek(globalKey, LIMITS.totpGlobal);
  const wait = Math.max(
    ipCheck.ok ? 0 : ipCheck.retryAfter,
    globalCheck.ok ? 0 : globalCheck.retryAfter
  );
  if (wait > 0) {
    await recordLogin({ success: false, stage: "rate-limited" });
    return {
      stage: "totp",
      error: `Too many codes tried. Wait ${waitMessage(wait)}.`,
    };
  }

  const code = String(formData.get("code") ?? "");
  if (!(await checkTotpCode(code))) {
    hit(ipKey, LIMITS.totpPerIp);
    hit(globalKey, LIMITS.totpGlobal);
    await recordLogin({ success: false, stage: "totp" });
    return { stage: "totp", error: "That code isn't right." };
  }

  reset(ipKey);
  reset(globalKey);
  await startSession();
  await recordLogin({ success: true, stage: "password+totp" });
  redirect("/admin");
}

export async function logoutAction() {
  // Revoke the row as well as dropping the cookie, so a copy of the cookie
  // taken beforehand is dead too — that is the whole point of storing sessions.
  const session = await currentSession();
  if (session) await revokeSession(session.id);

  const store = await cookies();
  store.delete(ADMIN_COOKIE);
  store.delete(PENDING_COOKIE);
  redirect("/admin/login");
}
