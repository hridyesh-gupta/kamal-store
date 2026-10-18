"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { sendReceiptEmail } from "@/lib/email";
import { mailConfigured, storeUrl } from "@/lib/mail";
import { productNames } from "@/lib/bundle-contents";
import type { Currency } from "@/lib/constants";

// The two things support does to an order that has already been paid for:
// send its email again, and take the access link away.

/** A bump's receipt and access belong to the payment that carried it. */
async function rootOf(orderId: string): Promise<string | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, parentOrderId: true },
  });
  return order ? (order.parentOrderId ?? order.id) : null;
}

/**
 * Send the receipt again, exactly as fulfilment sent it.
 *
 * For the ordinary case: it went to spam, or the buyer deleted it. It counts
 * against the daily email budget like any other receipt, because it is one.
 */
export async function resendReceipt(orderId: string) {
  await requireAdmin();

  const rootId = await rootOf(orderId);
  if (!rootId) redirect("/admin/sales");

  const order = await prisma.order.findUnique({
    where: { id: rootId },
    include: {
      buyer: true,
      product: { select: { name: true } },
      downloadTokens: { orderBy: { createdAt: "asc" }, take: 1 },
      childOrders: {
        orderBy: { createdAt: "asc" },
        include: {
          product: { select: { name: true } },
          downloadTokens: { orderBy: { createdAt: "asc" }, take: 1 },
        },
      },
    },
  });
  if (!order) redirect("/admin/sales");
  if (order.status !== "paid") {
    redirect(`/admin/sales/${orderId}?sent=unpaid`);
  }
  if (!mailConfigured()) {
    redirect(`/admin/sales/${orderId}?sent=unconfigured`);
  }

  const base = storeUrl();
  const paidRows = [
    { order, product: order.product, tokens: order.downloadTokens },
    ...order.childOrders.map((child) => ({
      order: child,
      product: child.product,
      tokens: child.downloadTokens,
    })),
  ].filter((row) => row.tokens.length > 0);

  if (paidRows.length === 0) {
    // Nothing to link to: re-sending a receipt with no download in it would
    // only confuse the buyer further.
    redirect(`/admin/sales/${orderId}?sent=nolink`);
  }

  await sendReceiptEmail({
    to: order.buyer.email,
    currency: order.currency as Currency,
    items: await Promise.all(
      paidRows.map(async (row) => ({
        productName: row.product?.name ?? "Your purchase",
        amount: row.order.amount,
        licenseKey: row.order.licenseKey,
        downloadUrl: `${base}/purchases/${row.tokens[0].token}`,
        includes: await productNames(row.order.bundleProductIds),
      }))
    ),
  });

  revalidatePath(`/admin/sales/${orderId}`);
  revalidatePath("/admin/emails");
  redirect(`/admin/sales/${orderId}?sent=ok`);
}

/**
 * Turn the access link off, or back on.
 *
 * For a link that has been shared around, or a chargeback. Revoking expires
 * every token in the payment - the parent order and its bumps - because they
 * were all handed over together.
 */
export async function setAccessRevoked(orderId: string, revoked: boolean) {
  await requireAdmin();

  const rootId = await rootOf(orderId);
  if (!rootId) redirect("/admin/sales");

  await prisma.downloadToken.updateMany({
    where: { order: { OR: [{ id: rootId }, { parentOrderId: rootId }] } },
    data: { expiresAt: revoked ? new Date() : null },
  });

  revalidatePath(`/admin/sales/${orderId}`);
  redirect(`/admin/sales/${orderId}?access=${revoked ? "revoked" : "restored"}`);
}
