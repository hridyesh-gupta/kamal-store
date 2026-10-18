import { prisma } from "@/lib/prisma";

// RFC 8058 one-click unsubscribe endpoint referenced by the List-Unsubscribe
// header. Inbox providers POST here; we mark the subscriber unsubscribed.
export async function POST(
  _req: Request,
  ctx: RouteContext<"/api/unsubscribe/[token]">
) {
  const { token } = await ctx.params;
  await prisma.subscriber.updateMany({
    where: { unsubscribeToken: token, unsubscribedAt: null },
    data: { unsubscribedAt: new Date() },
  });
  // Always 200 so providers don't retry, even for unknown/already-done tokens.
  return new Response("Unsubscribed.", { status: 200 });
}
