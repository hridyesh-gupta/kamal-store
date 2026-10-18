"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, currentSession, requireAdmin } from "@/lib/auth";
import {
  beginEnrolment,
  confirmEnrolment,
  disableTotp,
  revokeOtherSessions,
  revokeSession,
} from "@/lib/admin-security";
import { getSettings } from "@/lib/settings";
import { LIMITS, clientIp, hit, waitMessage } from "@/lib/rate-limit";

export type SecurityState = { error?: string; ok?: string };

/**
 * Revoke one signed-in device. Revoking the current one is allowed and simply
 * signs you out here too, which is what "log out this device" should do.
 */
export async function revokeSessionAction(
  _prev: SecurityState,
  formData: FormData
): Promise<SecurityState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "That session no longer exists." };

  const here = await currentSession();
  const isHere = here?.id === id;

  if (!(await revokeSession(id))) {
    return { error: "That session was already signed out." };
  }
  if (isHere) {
    const store = await cookies();
    store.delete(ADMIN_COOKIE);
    redirect("/admin/login");
  }
  revalidatePath(PAGE);
  return { ok: "That device has been signed out." };
}

/** Sign out everywhere except here — the "I lost a laptop" button. */
export async function revokeOtherSessionsAction(
  _prev: SecurityState,
  _formData: FormData
): Promise<SecurityState> {
  await requireAdmin();
  const here = await currentSession();
  if (!here) return { error: "Sign in again first." };

  const n = await revokeOtherSessions(here.id);
  revalidatePath(PAGE);
  return {
    ok:
      n === 0
        ? "No other devices were signed in."
        : `Signed out ${n} other device${n === 1 ? "" : "s"}.`,
  };
}

const PAGE = "/admin/login-sessions";

async function issuer() {
  const s = await getSettings();
  return s.storeName || "Creator Store";
}

/**
 * Create a new secret and show its QR. Admin-only, and it refuses to replace a
 * confirmed enrolment — turning 2FA off is a separate, code-protected step.
 */
export async function startTotpSetup(
  _prev: SecurityState,
  _formData: FormData
): Promise<SecurityState> {
  await requireAdmin();
  const r = await beginEnrolment(await issuer());
  revalidatePath(PAGE);
  return r.ok ? {} : { error: r.error };
}

export async function confirmTotpSetup(
  _prev: SecurityState,
  formData: FormData
): Promise<SecurityState> {
  await requireAdmin();

  // Even behind a login, cap this: it is a 6-digit guess like any other.
  const gate = hit(`totp-setup:${await clientIp()}`, LIMITS.totpPerIp);
  if (!gate.ok) {
    return { error: `Too many attempts. Try again in ${waitMessage(gate.retryAfter)}.` };
  }

  const code = String(formData.get("code") ?? "");
  if (!(await confirmEnrolment(code))) {
    return {
      error:
        "That code isn't right. Check your authenticator has finished adding the account, then use the code it shows now.",
    };
  }
  revalidatePath(PAGE);
  return { ok: "Two-factor authentication is on." };
}

export async function disableTotpAction(
  _prev: SecurityState,
  formData: FormData
): Promise<SecurityState> {
  await requireAdmin();

  const gate = hit(`totp-disable:${await clientIp()}`, LIMITS.totpPerIp);
  if (!gate.ok) {
    return { error: `Too many attempts. Try again in ${waitMessage(gate.retryAfter)}.` };
  }

  const r = await disableTotp(String(formData.get("code") ?? ""));
  if (!r.ok) return { error: r.error };
  revalidatePath(PAGE);
  return { ok: "Two-factor authentication is off." };
}
