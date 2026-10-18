import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { isExternalLink } from "@/lib/product-files";

// Serves a purchased file for a valid download token. Enforces optional expiry
// and download limits, and counts each download. With no object storage wired
// yet, seeded files have no real URL, so we return a clear placeholder; once R2
// is connected this redirects to a short-lived signed URL.
//
// External links go through here too rather than straight from the purchase
// page, so opening one is counted and logged exactly like a hosted file.
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/download/[token]">
) {
  const { token } = await ctx.params;
  const fileId = req.nextUrl.searchParams.get("file");

  const dt = await prisma.downloadToken.findUnique({
    where: { token },
    include: { order: true },
  });

  if (!dt || dt.order.status !== "paid") {
    return new Response("Invalid download link.", { status: 404 });
  }
  if (dt.expiresAt && dt.expiresAt < new Date()) {
    return new Response("This download link has expired.", { status: 410 });
  }
  if (dt.maxDownloads != null && dt.downloadCount >= dt.maxDownloads) {
    return new Response("Download limit reached.", { status: 410 });
  }

  // A bundle's order delivers the files of the products it contained when it
  // was bought, so those — and nothing else — are what this token can fetch.
  const files = await prisma.productFile.findMany({
    where: {
      productId: { in: [dt.order.productId, ...dt.order.bundleProductIds] },
    },
    orderBy: { position: "asc" },
  });
  const file = files.find((f) => f.id === fileId) ?? files[0];
  if (!file) return new Response("File not found.", { status: 404 });

  // Running total (used by the dashboard) plus a timestamped row per fetch
  // (used by the Downloads report). Both or neither.
  await prisma.$transaction([
    prisma.downloadToken.update({
      where: { id: dt.id },
      data: { downloadCount: { increment: 1 } },
    }),
    prisma.downloadEvent.create({
      data: {
        tokenId: dt.id,
        fileId: file.id,
        fileName: file.name,
        kind: isExternalLink(file.sizeBytes) ? "link" : "file",
      },
    }),
  ]);

  if (file.url) {
    return Response.redirect(file.url, 302);
  }

  // Placeholder until object storage is configured.
  return new Response(
    `Placeholder for "${file.name}".\n\n` +
      `Object storage (Cloudflare R2) isn't connected yet, so there's no real ` +
      `file to serve. Once it is, this link will download the actual file.\n\n` +
      `Order: ${dt.order.id}`,
    {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file.name}.txt"`,
      },
    }
  );
}
