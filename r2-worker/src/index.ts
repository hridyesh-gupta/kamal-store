/**
 * kamal-store R2 upload worker.
 *
 * A thin, password-gated proxy in front of the private `kamal-store` R2 bucket.
 * The store's Next.js server (never the browser) holds the password and talks
 * to this worker. The worker is the only thing with keys to the bucket.
 *
 * Routes (must match src/lib/r2.ts in the store app):
 *   POST   /api/auth            { password }            -> { token }     short-lived
 *   PUT    /api/upload/<key>    Bearer token + body     -> { ok, key }
 *   DELETE /api/file/<key>      Bearer token            -> { ok }        idempotent
 *   GET    /<key>                                       -> the file     public read
 *   GET    /  or  /health                               -> "ok"         liveness ping
 *
 * The key in the two /api/ routes is a single URL-encoded path segment
 * (the app calls encodeURIComponent on the whole key). The public read route
 * keeps the slashes as real path separators, matching how the app builds the
 * public URL, so the same object is written and read under the same key.
 */

// Minimal shapes for the bindings so this file needs no extra type packages.
// Cloudflare fills these in at runtime; esbuild strips the types at deploy.
interface R2Object {
  body: ReadableStream;
  httpEtag: string;
  size: number;
  writeHttpMetadata(headers: Headers): void;
}
interface R2Bucket {
  get(key: string): Promise<R2Object | null>;
  put(key: string, value: ReadableStream | ArrayBuffer | null, options?: unknown): Promise<unknown>;
  delete(key: string): Promise<void>;
}
interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
interface Env {
  BUCKET: R2Bucket;
  // Both secrets are required. The worker fails closed if either is missing,
  // rather than falling back to any default.
  UPLOAD_PASSWORD?: string;
  TOKEN_SECRET?: string;
  AUTH_IP_LIMITER: RateLimiter;
  AUTH_GLOBAL_LIMITER: RateLimiter;
}

// A token is valid for five minutes. The app fetches a fresh one for each
// operation and uses it straight away, so this is generous.
const TOKEN_TTL_SECONDS = 300;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// ---- base64url helpers -----------------------------------------------------

function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlToBytes(str: string): Uint8Array {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Web Crypto wants its byte inputs backed by a plain ArrayBuffer. Recent
// TypeScript types the output of TextEncoder (and our base64 decode) as
// possibly SharedArrayBuffer-backed, which Web Crypto's types reject. Copying
// into a fresh array hands Web Crypto exactly the shape it expects.
function cryptoInput(data: Uint8Array) {
  return new Uint8Array(data);
}

// ---- password check (constant time, no length leak) ------------------------

// Hash both sides to a fixed 32 bytes first, then compare every byte. Hashing
// first means the compare never reveals the real password's length, and the
// XOR loop never stops early, so it never reveals how much matched.
async function passwordMatches(given: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ga, gb] = await Promise.all([
    crypto.subtle.digest("SHA-256", cryptoInput(enc.encode(given))),
    crypto.subtle.digest("SHA-256", cryptoInput(enc.encode(expected))),
  ]);
  const a = new Uint8Array(ga);
  const b = new Uint8Array(gb);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// ---- tokens (random nonce + issued-at + expiry + HMAC) ---------------------

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    cryptoInput(new TextEncoder().encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function createToken(secret: string): Promise<string> {
  const nonce = crypto.getRandomValues(new Uint8Array(16));
  const now = Math.floor(Date.now() / 1000);
  const payload = { n: bytesToB64url(nonce), iat: now, exp: now + TOKEN_TTL_SECONDS };
  const payloadB64 = bytesToB64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, cryptoInput(new TextEncoder().encode(payloadB64)))
  );
  return `${payloadB64}.${bytesToB64url(sig)}`;
}

async function tokenIsValid(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;

  let sig: Uint8Array;
  try {
    sig = b64urlToBytes(sigB64);
  } catch {
    return false;
  }

  const key = await hmacKey(secret);
  // crypto.subtle.verify compares the signature in constant time.
  const signatureOk = await crypto.subtle.verify(
    "HMAC",
    key,
    cryptoInput(sig),
    cryptoInput(new TextEncoder().encode(payloadB64))
  );
  if (!signatureOk) return false;

  let payload: { exp?: unknown };
  try {
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(payloadB64)));
  } catch {
    return false;
  }
  if (typeof payload.exp !== "number") return false;
  return payload.exp >= Math.floor(Date.now() / 1000);
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function requireValidToken(request: Request, env: Env): Promise<boolean> {
  if (!env.TOKEN_SECRET) return false;
  const token = bearerToken(request);
  if (!token) return false;
  return tokenIsValid(token, env.TOKEN_SECRET);
}

// ---- route handlers --------------------------------------------------------

async function handleAuth(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // Rate limit before doing any work: a per-IP cap and a global cap, so a brute
  // force spread across many IPs still hits the global ceiling.
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const [perIp, global] = await Promise.all([
    env.AUTH_IP_LIMITER.limit({ key: ip }),
    env.AUTH_GLOBAL_LIMITER.limit({ key: "auth" }),
  ]);
  if (!perIp.success || !global.success) {
    return json({ error: "Too many attempts. Please slow down." }, 429);
  }

  if (!env.UPLOAD_PASSWORD || !env.TOKEN_SECRET) {
    return json({ error: "Worker is not configured with its secrets." }, 500);
  }

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }
  if (typeof body.password !== "string") {
    return json({ error: "Missing password." }, 400);
  }

  if (!(await passwordMatches(body.password, env.UPLOAD_PASSWORD))) {
    return json({ error: "Invalid password." }, 401);
  }

  const token = await createToken(env.TOKEN_SECRET);
  return json({ token });
}

async function handleUpload(request: Request, env: Env, key: string): Promise<Response> {
  if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405);
  if (!(await requireValidToken(request, env))) return json({ error: "Unauthorized" }, 401);
  if (!key) return json({ error: "Missing key." }, 400);

  const contentType = request.headers.get("Content-Type") || "application/octet-stream";
  await env.BUCKET.put(key, request.body, { httpMetadata: { contentType } });
  return json({ ok: true, key });
}

async function handleDelete(request: Request, env: Env, key: string): Promise<Response> {
  if (request.method !== "DELETE") return json({ error: "Method not allowed" }, 405);
  if (!(await requireValidToken(request, env))) return json({ error: "Unauthorized" }, 401);
  if (!key) return json({ error: "Missing key." }, 400);

  // R2 delete is idempotent: a key that was never there still counts as gone.
  await env.BUCKET.delete(key);
  return json({ ok: true });
}

async function handlePublicRead(request: Request, env: Env, key: string): Promise<Response> {
  if (!key) return json({ error: "Not found" }, 404);

  const object = await env.BUCKET.get(key);
  if (!object) return json({ error: "Not found" }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  // Keys are unique (timestamp + random), so a file at a key never changes.
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("Access-Control-Allow-Origin", "*");

  if (request.method === "HEAD") return new Response(null, { headers });
  return new Response(object.body, { headers });
}

// Decode the <key> segment of an /api/ route. The app encodes the whole key
// with encodeURIComponent, so it arrives as one segment (slashes are %2F).
function keyFromApiPath(pathname: string, prefix: string): string | null {
  const encoded = pathname.slice(prefix.length);
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

// Rebuild the key for a public read. The app keeps slashes real and encodes
// each segment, so decode each segment and join them back with slashes.
function keyFromPublicPath(pathname: string): string | null {
  const raw = pathname.replace(/^\/+/, "");
  const parts = raw.split("/");
  const decoded: string[] = [];
  for (const part of parts) {
    try {
      decoded.push(decodeURIComponent(part));
    } catch {
      return null;
    }
  }
  return decoded.join("/");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url);
      const path = url.pathname;

      if (path === "/" || path === "/health") {
        return new Response("ok", { headers: { "Content-Type": "text/plain" } });
      }

      if (path === "/api/auth") {
        return handleAuth(request, env);
      }

      if (path.startsWith("/api/upload/")) {
        const key = keyFromApiPath(path, "/api/upload/");
        if (key === null) return json({ error: "Bad key encoding." }, 400);
        return handleUpload(request, env, key);
      }

      if (path.startsWith("/api/file/")) {
        const key = keyFromApiPath(path, "/api/file/");
        if (key === null) return json({ error: "Bad key encoding." }, 400);
        return handleDelete(request, env, key);
      }

      // Anything else is a public file read.
      if (request.method === "GET" || request.method === "HEAD") {
        const key = keyFromPublicPath(path);
        if (key === null) return json({ error: "Not found" }, 404);
        return handlePublicRead(request, env, key);
      }

      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: `Worker error: ${(err as Error).message}` }, 500);
    }
  },
};
