import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { fulfillOrder } from "@/lib/fulfillment";

// Razorpay webhook. A backup to the client callback: fulfils the order when a
// payment is captured, even if the buyer closed the tab, and records a decline
// so a failed payment stops looking like an abandoned checkout. Idempotent.
export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";

  if (!verifyWebhookSignature(raw, signature)) {
    return new Response("Invalid signature", { status: 400 });
  }

  // Webhook health. A signature that checks out means Razorpay can still
  // reach us; an endpoint that silently stops is how a paid order goes
  // undelivered, and nothing else would notice.
  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: { lastWebhookAt: new Date() },
    create: { id: "singleton", lastWebhookAt: new Date() },
  });

  let event: {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event === "payment.captured" || event.event === "order.paid") {
    const payment = event.payload?.payment?.entity;
    const rzpOrderId = payment?.order_id;
    const paymentId = payment?.id;
    if (rzpOrderId && paymentId) {
      // Order bumps share the parent's gateway order id, so the lookup is
      // pinned to the parent — fulfilling it cascades to the bumps, whereas
      // matching a bump first would settle only that one row.
      const order = await prisma.order.findFirst({
        where: { providerOrderId: rzpOrderId, parentOrderId: null },
      });
      if (order && order.status !== "paid") {
        try {
          await fulfillOrder(order.id, paymentId);
        } catch (e) {
          console.error("webhook fulfil failed", e);
          // 200 anyway so Razorpay doesn't hammer retries; we can reconcile.
        }
      }
    }
  }

  // A declined card. Without this the order sits at "created" forever, mixed in
  // with genuine abandoned checkouts, and the buyer gets told they never tried
  // to pay when in fact their payment bounced.
  if (event.event === "payment.failed") {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) {
      // Bumps share the parent's gateway order id and settle in the same
      // payment, so the decline applies to every row in the group.
      const order = await prisma.order.findFirst({
        where: { providerOrderId: rzpOrderId, parentOrderId: null },
      });
      // Only ever downgrade an unpaid order: a retry that succeeded later must
      // not be undone by a late delivery of the earlier failure event.
      if (order && order.status === "created") {
        await prisma.order.updateMany({
          where: {
            OR: [{ id: order.id }, { parentOrderId: order.id }],
            status: "created",
          },
          data: { status: "failed" },
        });
      }
    }
  }

  return new Response("ok", { status: 200 });
}
