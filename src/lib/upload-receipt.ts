import crypto from "node:crypto";
import { requiredSecret, safeEqual, SESSION_TTL_MS } from "./auth";

/**
 * Proof that a file was uploaded through the admin editor.
 *
 * A picked file lands in R2 the moment it is chosen, long before anything is
 * saved. When it is then removed, or the tab is closed, that file is
 * referenced by nothing — but on its own the server cannot tell it apart from
 * any other unreferenced object under our prefix, including files that were
 * already there and are not this code's to clear out.
 *
 * So the upload routes hand back a receipt with every URL: an HMAC over the
 * URL and the moment it was issued. The discard route only deletes URLs that
 * arrive with a valid receipt, which limits it to files the editor uploaded
 * itself, and it still refuses any file something in the database uses.
 */

/** A receipt should not outlive the login that obtained it. */
const MAX_AGE_MS = SESSION_TTL_MS;

/** Slack for instances whose clocks disagree by a moment. */
const CLOCK_SKEW_MS = 60 * 1000;

function mac(url: string, issuedAt: number): string {
  return crypto
    .createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update(`upload-receipt:${issuedAt}:${url}`)
    .digest("base64url");
}

export function signUploadReceipt(url: string): string {
  const issuedAt = Date.now();
  return `${issuedAt}.${mac(url, issuedAt)}`;
}

export function verifyUploadReceipt(url: string, receipt: string): boolean {
  const dot = receipt.indexOf(".");
  if (dot <= 0) return false;
  const issuedAt = Number(receipt.slice(0, dot));
  if (!Number.isSafeInteger(issuedAt)) return false;
  const age = Date.now() - issuedAt;
  if (age < -CLOCK_SKEW_MS || age > MAX_AGE_MS) return false;
  return safeEqual(receipt.slice(dot + 1), mac(url, issuedAt));
}
