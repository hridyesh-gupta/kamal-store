import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteUnreferencedFiles } from "@/lib/r2-cleanup";
import { verifyUploadReceipt } from "@/lib/upload-receipt";

/** One editor never holds more than a handful of unsaved uploads. */
const MAX_ITEMS = 50;

/**
 * Deletes files the admin uploaded and never saved: removed from the editor
 * before saving, or left behind when the tab was refreshed, closed or
 * navigated away from.
 *
 * The editor calls this with `fetch`, and with `navigator.sendBeacon` while the
 * page unloads — which is why it is a route and not a server action: a beacon
 * can only POST to a URL.
 *
 * A file is only deleted when all three hold:
 *   - the request comes from a signed-in admin;
 *   - the URL arrives with the receipt its upload returned, so only files the
 *     editor uploaded itself can be named here;
 *   - nothing in the database references it. deleteUnreferencedFiles checks
 *     that, and also keeps to this project's own prefix in the shared bucket.
 * The last check is what makes a late or repeated request harmless: once a
 * save has stored the URL, the file is referenced and stays.
 */
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const raw = (body as { items?: unknown } | null)?.items;
  const items = Array.isArray(raw) ? raw.slice(0, MAX_ITEMS) : [];
  const urls = items.flatMap((item) => {
    const { url, receipt } = (item ?? {}) as { url?: unknown; receipt?: unknown };
    return typeof url === "string" &&
      typeof receipt === "string" &&
      verifyUploadReceipt(url, receipt)
      ? [url]
      : [];
  });

  const deleted = await deleteUnreferencedFiles(urls);
  return NextResponse.json({ deleted });
}
