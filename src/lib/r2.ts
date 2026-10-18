/**
 * Cloudflare R2 uploads via the shared Hridx r2-upload Worker (bucket
 * `hridx-downloads`). Server-side only — the Worker password must never reach
 * the browser. Our images are namespaced under R2_KEY_PREFIX so they don't
 * collide with other apps sharing the bucket.
 *
 * Flow:
 *   1. POST /api/auth { password }      -> { token }   (short-lived)
 *   2. PUT  /api/upload/<key> (Bearer)  -> { ok, key }
 *   3. Public URL = `${R2_PUBLIC_BASE}/<key>`
 */

const ENDPOINT = (process.env.R2_UPLOAD_ENDPOINT || "").replace(/\/+$/, "");
const PASSWORD = process.env.R2_UPLOAD_PASSWORD || "";
const PUBLIC_BASE = (process.env.R2_PUBLIC_BASE || "").replace(/\/+$/, "");
const KEY_PREFIX = process.env.R2_KEY_PREFIX || "kamal-store/";

export function isR2Configured(): boolean {
  return Boolean(ENDPOINT && PASSWORD && PUBLIC_BASE);
}

/** Turn an arbitrary filename into a safe, lowercase R2 key segment. */
function sanitizeName(name: string): string {
  const dot = name.lastIndexOf(".");
  const rawExt = dot >= 0 ? name.slice(dot + 1) : "";
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  const base =
    (dot >= 0 ? name.slice(0, dot) : name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "image";
  return ext ? `${base}.${ext}` : base;
}

async function getToken(): Promise<string> {
  const res = await fetch(`${ENDPOINT}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: PASSWORD }),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error || `R2 auth failed (${res.status})`);
  }
  const data = (await res.json()) as { token?: string };
  if (!data.token) throw new Error("R2 auth returned no token");
  return data.token;
}

/** Upload a blob to R2 and return its public URL. */
export async function uploadToR2(
  body: Blob,
  originalName: string,
  contentType: string
): Promise<{ url: string; key: string }> {
  if (!isR2Configured()) throw new Error("R2 is not configured");

  const token = await getToken();
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const key = `${KEY_PREFIX}${unique}-${sanitizeName(originalName)}`;

  const res = await fetch(`${ENDPOINT}/api/upload/${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": contentType || "application/octet-stream",
    },
    body,
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error || `R2 upload failed (${res.status})`);
  }

  const url = `${PUBLIC_BASE}/${key.split("/").map(encodeURIComponent).join("/")}`;
  return { url, key };
}

// ---- Deletion --------------------------------------------------------------
//
// Uploads used to be one-way: removing an image in the admin only dropped its
// URL from a form field, so every file ever uploaded stayed in the bucket for
// ever. These delete it at the moment it stops being referenced.
//
// The bucket is shared with other projects, so two guards decide whether a URL
// is ours to delete, and BOTH must pass. Anything else is ignored rather than
// guessed at.

/**
 * The R2 object key behind a public URL, or null when the URL is not one of
 * ours. Null means "not ours to touch" — a URL on another host, or a key
 * outside this project's prefix, gets no delete call at all.
 */
export function keyFromPublicUrl(url: string): string | null {
  if (!PUBLIC_BASE || !url.startsWith(`${PUBLIC_BASE}/`)) return null;

  let key: string;
  try {
    key = decodeURIComponent(url.slice(PUBLIC_BASE.length + 1));
  } catch {
    return null; // malformed escape sequence
  }
  key = key.split("?")[0].split("#")[0];

  // The prefix guard is the one that keeps this project out of every other
  // project's files in the same bucket.
  if (!key.startsWith(KEY_PREFIX)) return null;
  // Nothing may climb out of the prefix.
  if (!key || key.includes("..")) return null;
  return key;
}

/**
 * Delete one uploaded file by its public URL.
 *
 * Returns true when the object is gone (R2's delete is idempotent, so a key
 * that was never there counts). Returns false when the URL isn't ours or the
 * Worker refused — deliberately without throwing, because failing to tidy up
 * a file must never be the reason a seller can't save their product.
 */
export async function deleteFromR2(url: string): Promise<boolean> {
  if (!isR2Configured()) return false;
  const key = keyFromPublicUrl(url);
  if (!key) return false;

  try {
    const token = await getToken();
    const res = await fetch(`${ENDPOINT}/api/file/${encodeURIComponent(key)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      console.error(`R2 delete failed (${res.status}) for ${key}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("R2 delete error:", error);
    return false;
  }
}
