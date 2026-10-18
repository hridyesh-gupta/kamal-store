import crypto from "node:crypto";

// RFC 6238 TOTP (and the RFC 4226 HOTP it builds on), implemented directly
// because the whole algorithm is ~40 lines and a dependency here would be a
// dependency in the login path.
//
// Defaults are the ones every authenticator app assumes when the otpauth URI
// omits them: SHA-1, 6 digits, a 30-second step. Do not "upgrade" the hash —
// Google Authenticator and most others ignore the algorithm parameter, so a
// mismatch produces codes that look right and never verify.

const STEP_SECONDS = 30;
const DIGITS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

/** Tolerant of spaces and lowercase, since people retype these by hand. */
export function base32Decode(input: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of input.toUpperCase()) {
    const idx = B32.indexOf(ch);
    if (idx < 0) continue; // skip spaces, padding, anything stray
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 20 random bytes — the size RFC 4226 recommends for SHA-1. */
export function generateSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secret: Buffer, counter: number, digits = DIGITS): string {
  const block = Buffer.alloc(8);
  block.writeBigUInt64BE(BigInt(counter));
  const mac = crypto.createHmac("sha1", secret).update(block).digest();

  // Dynamic truncation (RFC 4226 §5.4): the low nibble of the last byte picks
  // which 4 bytes of the MAC become the code.
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);

  return String(binary % 10 ** digits).padStart(digits, "0");
}

/** The code an authenticator app shows right now for this secret. */
export function totpCode(
  secretB32: string,
  atMs: number = Date.now(),
  digits = DIGITS
): string {
  const counter = Math.floor(atMs / 1000 / STEP_SECONDS);
  return hotp(base32Decode(secretB32), counter, digits);
}

function sameCode(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Verify a submitted code, allowing `window` steps either side so a phone
 * clock that drifts by a few seconds still works. window=1 means the code is
 * accepted for roughly 90 seconds, which is the usual trade-off.
 */
export function verifyTotp(
  secretB32: string,
  code: string,
  atMs: number = Date.now(),
  window = 1
): boolean {
  const clean = code.replace(/\D/g, "");
  if (clean.length !== DIGITS) return false;

  const secret = base32Decode(secretB32);
  if (secret.length === 0) return false;

  const counter = Math.floor(atMs / 1000 / STEP_SECONDS);
  for (let drift = -window; drift <= window; drift++) {
    if (sameCode(hotp(secret, counter + drift), clean)) return true;
  }
  return false;
}

/**
 * The otpauth:// URI that goes into the QR code. The label is
 * "Issuer:account", and `issuer` is repeated as a parameter because apps
 * disagree about which one they read.
 */
export function otpauthUri(opts: {
  secret: string;
  issuer: string;
  account: string;
}): string {
  const label = `${opts.issuer}:${opts.account}`;
  const params = new URLSearchParams({
    secret: opts.secret,
    issuer: opts.issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

/** Groups the secret into 4-character blocks for manual entry. */
export function formatSecretForDisplay(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}
