import crypto from "node:crypto";
import { requiredSecret } from "./auth";

// Authenticated encryption for the few secrets that have to live in the
// database rather than in Secret Manager — currently just the TOTP seed.
//
// The key is derived from SESSION_SECRET, which is held in Secret Manager and
// never stored in Postgres. So a database-only leak (a stray connection string,
// a backup left somewhere) does not hand over the second factor.
//
// The trade-off is deliberate and worth knowing: rotating SESSION_SECRET makes
// existing sealed values undecryptable. `open` returns null rather than
// throwing so callers can treat that as "2FA needs re-enrolling" instead of
// crashing. Recovery is documented in .env.example.

function key(): Buffer {
  // Domain-separated so this key can never collide with the session HMAC.
  return crypto
    .createHash("sha256")
    .update("secret-box-v1:" + requiredSecret("SESSION_SECRET"))
    .digest();
}

/** AES-256-GCM. Returns "iv.tag.ciphertext", all base64url. */
export function seal(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    enc.toString("base64url"),
  ].join(".");
}

/** Null when the value is malformed, tampered with, or sealed under an old key. */
export function open(sealed: string): string | null {
  try {
    const parts = sealed.split(".");
    if (parts.length !== 3) return null;
    const [iv, tag, enc] = parts.map((p) => Buffer.from(p, "base64url"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString(
      "utf8"
    );
  } catch {
    return null;
  }
}
