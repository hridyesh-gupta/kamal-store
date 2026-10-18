import { headers } from "next/headers";
import { prisma } from "./prisma";
import { open, seal } from "./secret-box";
import { clientIp } from "./rate-limit";
import { generateSecret, otpauthUri, verifyTotp } from "./totp";

// Sign-in history and TOTP enrolment for the single admin account.

export type LoginStage =
  | "password"
  | "password+totp"
  | "totp"
  | "rate-limited";

/**
 * Write one sign-in attempt to the log. Never throws: an audit write failing
 * must not be able to stop someone logging in, or a full disk becomes a
 * lockout. Failures are logged to the server console instead.
 */
export async function recordLogin(input: {
  success: boolean;
  stage: LoginStage;
}): Promise<void> {
  try {
    const h = await headers();
    await prisma.adminLogin.create({
      data: {
        success: input.success,
        stage: input.stage,
        ip: (await clientIp()).slice(0, 64),
        userAgent: (h.get("user-agent") ?? "").slice(0, 300),
      },
    });
  } catch (e) {
    console.error("could not record admin login", e);
  }
}

export async function listLogins(limit = 100) {
  return prisma.adminLogin.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

/** One page of sign-in attempts, newest first, with the total behind it. */
export async function listLoginsPage(skip: number, take: number) {
  const [rows, total] = await Promise.all([
    prisma.adminLogin.findMany({
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.adminLogin.count(),
  ]);
  return { rows, total };
}

export async function loginCounts() {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [total, failed] = await Promise.all([
    prisma.adminLogin.count({ where: { createdAt: { gte: since } } }),
    prisma.adminLogin.count({
      where: { createdAt: { gte: since }, success: false },
    }),
  ]);
  return { total, failed, since };
}

// ---- Signed-in devices ----------------------------------------------------

/**
 * Sessions worth showing: everything still live, plus recently revoked ones so
 * a revoke visibly takes effect rather than a row just vanishing. Expired
 * sessions are dropped — they are already powerless and only add noise.
 */
export async function listSessions() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return prisma.adminSession.findMany({
    where: {
      expiresAt: { gt: new Date() },
      OR: [{ revokedAt: null }, { revokedAt: { gt: cutoff } }],
    },
    orderBy: { lastSeenAt: "desc" },
    take: 50,
  });
}

/** Revoke one device. Returns false if it was already gone. */
export async function revokeSession(id: string): Promise<boolean> {
  const r = await prisma.adminSession.updateMany({
    where: { id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return r.count > 0;
}

/** Revoke every session except the one making the request. */
export async function revokeOtherSessions(keepId: string): Promise<number> {
  const r = await prisma.adminSession.updateMany({
    where: { id: { not: keepId }, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() },
  });
  return r.count;
}

/**
 * Drop rows that are long past useful. Called opportunistically when the
 * sessions list is viewed, so the table cannot grow forever without needing a
 * scheduled job.
 */
export async function pruneSessions(): Promise<void> {
  try {
    await prisma.adminSession.deleteMany({
      where: { expiresAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
    });
  } catch (e) {
    console.error("could not prune admin sessions", e);
  }
}

// ---- TOTP enrolment -------------------------------------------------------

export type TotpState =
  /** Never set up. */
  | { status: "off" }
  /** A secret exists but no correct code has proved it was scanned yet. */
  | { status: "pending"; secret: string; uri: string }
  /** Enrolled and enforced at login. */
  | { status: "on"; confirmedAt: Date }
  /**
   * Enrolled, but the stored seed can no longer be decrypted — SESSION_SECRET
   * was rotated. Login must fail closed rather than silently skip the second
   * factor, so this is surfaced as its own state.
   */
  | { status: "unreadable" };

async function row() {
  return prisma.adminTotp.findUnique({ where: { id: "singleton" } });
}

export async function getTotpState(issuer: string): Promise<TotpState> {
  const r = await row();
  if (!r) return { status: "off" };

  const secret = open(r.secretEnc);
  if (!secret) return { status: "unreadable" };

  if (r.confirmedAt) return { status: "on", confirmedAt: r.confirmedAt };
  return {
    status: "pending",
    secret,
    uri: otpauthUri({ secret, issuer, account: "admin" }),
  };
}

/** True when a correct code is required to finish a login. */
export async function totpRequired(): Promise<boolean> {
  const r = await row();
  return Boolean(r?.confirmedAt);
}

/**
 * Start (or restart) enrolment. Any unconfirmed secret is replaced, so a
 * half-finished attempt can simply be redone. Refuses to overwrite a confirmed
 * enrolment — that has to be turned off explicitly first, with a valid code.
 */
export async function beginEnrolment(
  issuer: string
): Promise<{ ok: true; secret: string; uri: string } | { ok: false; error: string }> {
  const existing = await row();
  if (existing?.confirmedAt) {
    return { ok: false, error: "Two-factor authentication is already on." };
  }

  const secret = generateSecret();
  const secretEnc = seal(secret);
  await prisma.adminTotp.upsert({
    where: { id: "singleton" },
    update: { secretEnc, confirmedAt: null },
    create: { id: "singleton", secretEnc },
  });

  return {
    ok: true,
    secret,
    uri: otpauthUri({ secret, issuer, account: "admin" }),
  };
}

/** Finish enrolment: a correct code proves the authenticator really has the seed. */
export async function confirmEnrolment(code: string): Promise<boolean> {
  const r = await row();
  if (!r || r.confirmedAt) return false;

  const secret = open(r.secretEnc);
  if (!secret || !verifyTotp(secret, code)) return false;

  await prisma.adminTotp.update({
    where: { id: "singleton" },
    data: { confirmedAt: new Date() },
  });
  return true;
}

/** Check a code against the confirmed enrolment, at login time. */
export async function checkTotpCode(code: string): Promise<boolean> {
  const r = await row();
  if (!r?.confirmedAt) return false;

  const secret = open(r.secretEnc);
  if (!secret) return false;
  return verifyTotp(secret, code);
}

/**
 * Turn 2FA off. Requires a currently valid code so that a borrowed session
 * cannot quietly remove the second factor — except when the seed is
 * unreadable, which is the documented way out of a SESSION_SECRET rotation.
 */
export async function disableTotp(
  code: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await row();
  if (!r) return { ok: false, error: "Two-factor authentication is not on." };

  const secret = open(r.secretEnc);
  if (secret && r.confirmedAt && !verifyTotp(secret, code)) {
    return { ok: false, error: "That code isn't right. Try the current one." };
  }

  await prisma.adminTotp.delete({ where: { id: "singleton" } });
  return { ok: true };
}
