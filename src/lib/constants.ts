// Central place for the string-union "enums" mirrored from the Prisma schema
// (SQLite has no native enums) and a few brand constants.

export const STORE = {
  // Fallback display name. The authoritative value lives in the Settings row;
  // this is used before settings load or as a default when seeding.
  name: "My Store",
  // Change this once a real domain is bought.
  url: process.env.NEXT_PUBLIC_STORE_URL ?? "http://localhost:3000",
} as const;

export type Currency = "INR" | "USD";
export type PaymentProviderName = "razorpay" | "dodo" | "mock";
export type OrderStatus = "created" | "paid" | "failed" | "refunded";
export type DiscountType = "percent" | "fixed";
export type UpsellType = "upsell" | "cross_sell" | "order_bump";
export type CurrencyMode = "auto" | "inr" | "usd";

export const ORDER_STATUS: Record<string, OrderStatus> = {
  CREATED: "created",
  PAID: "paid",
  FAILED: "failed",
  REFUNDED: "refunded",
};

/**
 * Shown beside a review when the admin hasn't uploaded a picture for that
 * reviewer. Uploading one overrides it; removing the upload brings it back,
 * because the fallback is resolved at render rather than stored on the row.
 */
export const DEFAULT_REVIEWER_AVATAR = "/gumroad-default-avatar-5.png";
