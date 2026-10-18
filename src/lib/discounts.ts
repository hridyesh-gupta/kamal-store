import { prisma } from "./prisma";
import type { Currency } from "./constants";

export type DiscountResult = {
  ok: boolean;
  message: string;
  amountOff: number; // minor units
  id: string | null;
};

// Validates a discount code against a product/currency and computes how much to
// take off `base` (pre-discount charge, minor units). Pure of side effects —
// redemption is only incremented when an order is actually paid.
export async function evaluateDiscount(
  codeStr: string,
  productId: string,
  currency: Currency,
  base: number
): Promise<DiscountResult> {
  const code = await prisma.discountCode.findUnique({
    where: { code: codeStr.trim().toUpperCase() },
  });
  const fail = (message: string): DiscountResult => ({
    ok: false,
    message,
    amountOff: 0,
    id: null,
  });

  if (!code || !code.active) return fail("Invalid code");
  if (code.expiresAt && code.expiresAt < new Date()) return fail("Code expired");
  if (code.maxRedemptions != null && code.timesRedeemed >= code.maxRedemptions)
    return fail("Code fully redeemed");
  if (code.productId && code.productId !== productId)
    return fail("Not valid for this product");

  let amountOff = 0;
  if (code.type === "percent") {
    amountOff = Math.round((base * code.percent) / 100);
  } else {
    if (code.currency !== currency) return fail("Not valid in this currency");
    amountOff = code.amount;
  }
  amountOff = Math.min(amountOff, base);

  return {
    ok: true,
    message:
      code.type === "percent" ? `${code.percent}% off applied` : `Discount applied`,
    amountOff,
    id: code.id,
  };
}
