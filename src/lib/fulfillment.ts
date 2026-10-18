import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { generateLicenseKey } from "./license";
import { sendReceiptEmail } from "./email";
import { storeUrl } from "./mail";
import { fetchRazorpayPayment, paymentMethodLabel } from "./razorpay";
import { productNames } from "./bundle-contents";
import type { Currency } from "./constants";

type ClaimedOrder = {
  /** True only for the caller that flipped this row from unpaid to paid. */
  won: boolean;
  token: string;
  licenseKey: string;
};

/**
 * Mark one order paid and make sure it has a license key and a download token.
 *
 * Atomically claims the row: only the first caller to flip status from
 * "not paid" → "paid" wins. That's what makes the browser callback and the
 * (possibly duplicated) webhooks idempotent — exactly one receipt is ever sent.
 */
async function claimOrder(
  orderId: string,
  productId: string,
  existingLicenseKey: string,
  providerPaymentId: string
): Promise<ClaimedOrder> {
  const licenseKey = existingLicenseKey || generateLicenseKey();

  const won = await prisma.$transaction(async (tx) => {
    const claim = await tx.order.updateMany({
      where: { id: orderId, status: { not: "paid" } },
      data: {
        status: "paid",
        paidAt: new Date(),
        providerPaymentId,
        licenseKey,
      },
    });
    if (claim.count !== 1) return false;

    // A product showing an admin-set sales count keeps counting from it, the
    // same way the real count would go up with this sale. Inside the claim's
    // transaction, so the webhook and the browser callback racing to settle one
    // order still add exactly one. Products showing the real count (null) are
    // left alone.
    await tx.product.updateMany({
      where: { id: productId, overrideSalesCount: { not: null } },
      data: { overrideSalesCount: { increment: 1 } },
    });
    return true;
  });

  // One token per order: reuse the existing one, else create it.
  let token = await prisma.downloadToken.findFirst({
    where: { orderId },
    orderBy: { createdAt: "asc" },
  });
  if (!token) {
    token = await prisma.downloadToken.create({ data: { orderId } });
  }

  return { won, token: token.token, licenseKey };
}

/**
 * Settle a created order: mark paid, issue a license + download token, redeem
 * the discount, and email the receipt. Idempotent — returns the existing token
 * if already paid, so the webhook and the client callback can't double-fulfil.
 *
 * Order bumps ticked at checkout are their own Order rows hanging off this one
 * (`parentOrderId`) and settle in the same payment, so they're claimed here
 * too. There is no second gateway callback for them, and they share one receipt
 * — a sale is one email, not one per line item.
 *
 * Plain server function (NOT a server action) so it can't be invoked from the
 * browser to mark arbitrary orders paid.
 */
export async function fulfillOrder(
  orderId: string,
  providerPaymentId: string
): Promise<string> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { product: true, buyer: true },
  });
  if (!order) throw new Error("Order not found");

  // Only a parent cascades. Called with a bump's own id (nothing does today),
  // this settles just that row rather than re-fulfilling its siblings.
  const bumps = order.parentOrderId
    ? []
    : await prisma.order.findMany({
      where: { parentOrderId: order.id },
      include: { product: true },
      orderBy: { createdAt: "asc" },
    });

  const claimed = await claimOrder(
    order.id,
    order.productId,
    order.licenseKey,
    providerPaymentId
  );
  const claimedBumps = await Promise.all(
    bumps.map(async (bump) => ({
      order: bump,
      claim: await claimOrder(
        bump.id,
        bump.productId,
        bump.licenseKey,
        providerPaymentId
      ),
    }))
  );

  // Only the winner of the parent claim redeems the discount and emails.
  if (claimed.won) {
    if (order.discountCodeId) {
      await prisma.discountCode.update({
        where: { id: order.discountCodeId },
        data: { timesRedeemed: { increment: 1 } },
      });
    }

    // A bundle's line also names what it contains: that is what the buyer is
    // about to download, and the bundle's own name doesn't say.
    await sendReceiptEmail({
      to: order.buyer.email,
      currency: order.currency as Currency,
      items: [
        {
          productName: order.product.name,
          amount: order.amount,
          licenseKey: claimed.licenseKey,
          downloadUrl: `${storeUrl()}/purchases/${claimed.token}`,
          includes: await productNames(order.bundleProductIds),
        },
        ...(await Promise.all(
          claimedBumps.map(async (b) => ({
            productName: b.order.product.name,
            amount: b.order.amount,
            licenseKey: b.claim.licenseKey,
            downloadUrl: `${storeUrl()}/purchases/${b.claim.token}`,
            includes: await productNames(b.order.bundleProductIds),
          }))
        )),
      ],
    });

    // Only Razorpay knows how the buyer paid, for the purchase page, and it asks
    // for a phone number in its own window, which fills in ours when the buyer
    // skipped it. Best effort — a failure here never blocks the purchase.
    if (order.provider === "razorpay") {
      try {
        const payment = await fetchRazorpayPayment(providerPaymentId);
        const method = paymentMethodLabel(payment?.method);
        if (method) {
          // Bumps were paid in the same payment.
          await prisma.order.updateMany({
            where: { OR: [{ id: order.id }, { parentOrderId: order.id }] },
            data: { paymentMethod: method },
          });
        }
        if (!order.buyer.phone && payment?.contact) {
          await prisma.buyer.update({
            where: { id: order.buyerId },
            data: { phone: String(payment.contact) },
          });
        }
      } catch (e) {
        console.error("recording payment details failed", e);
      }
    }

    // "Email me about new products" at checkout. Upserted, so a repeat buyer is
    // never duplicated, and someone who had opted out is opted back in — they
    // just asked for it. No welcome email: the receipt is already on its way.
    if (order.subscribeOptIn) {
      try {
        await prisma.subscriber.upsert({
          where: { email: order.buyer.email },
          update: { unsubscribedAt: null },
          create: { email: order.buyer.email, name: order.buyer.name },
        });
        revalidatePath("/admin/emails");
      } catch (e) {
        console.error("checkout subscribe failed", e);
      }
    }
  }

  revalidatePath("/");
  revalidatePath(`/l/${order.product.slug}`);
  for (const bump of bumps) revalidatePath(`/l/${bump.product.slug}`);
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  return claimed.token;
}
