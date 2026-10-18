"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { parseIstEndOfDay } from "@/lib/admin-format";
import type { Currency, DiscountType } from "@/lib/constants";

// Discount codes for the storefront checkout. The buyer-facing half of this
// already existed (evaluateDiscount + the Apply box); these actions are the
// missing admin half that puts rows in the table.

const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;

/** Every outcome reports back to the Checkout screen's discounts panel. */
function back(params: Record<string, string>): never {
  const q = new URLSearchParams(params).toString();
  redirect(`/admin/checkout?${q}#discounts`);
}

function revalidateDiscountViews() {
  revalidatePath("/admin/checkout");
  // The checkout page reads codes live, but the product pages don't cache a
  // discount anywhere — only the admin view needs busting.
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

/** Read a money field typed in MAJOR units (₹/$) into stored minor units. */
function majorToMinor(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

function intOrNull(value: string): number | null {
  if (!value) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.floor(n);
}

/**
 * Shape a create/update payload from the form, or return the error key the
 * panel should show. Shared so an edit can't accept something a create would
 * have rejected.
 */
function readForm(fd: FormData):
  | { ok: true; data: {
      code: string;
      type: DiscountType;
      percent: number;
      amount: number;
      currency: Currency;
      productId: string | null;
      maxRedemptions: number | null;
      expiresAt: Date | null;
      active: boolean;
    } }
  | { ok: false; error: string } {
  const code = str(fd, "code").toUpperCase().replace(/\s+/g, "");
  if (!CODE_RE.test(code)) return { ok: false, error: "code_invalid" };

  const type: DiscountType = str(fd, "type") === "fixed" ? "fixed" : "percent";
  const currency: Currency = str(fd, "currency") === "USD" ? "USD" : "INR";

  let percent = 0;
  let amount = 0;
  if (type === "percent") {
    percent = Math.round(Number(str(fd, "percent")) || 0);
    if (percent < 1 || percent > 100) return { ok: false, error: "percent_range" };
  } else {
    amount = majorToMinor(str(fd, "amount"));
    if (amount < 1) return { ok: false, error: "amount_range" };
  }

  const expiresRaw = str(fd, "expiresAt");
  const expiresAt = expiresRaw ? parseIstEndOfDay(expiresRaw) : null;
  if (expiresRaw && !expiresAt) return { ok: false, error: "date_invalid" };

  return {
    ok: true,
    data: {
      code,
      type,
      percent,
      amount,
      currency,
      productId: str(fd, "productId") || null,
      maxRedemptions: intOrNull(str(fd, "maxRedemptions")),
      expiresAt,
      active: fd.get("active") != null,
    },
  };
}

/** Prisma's unique-constraint code — the only create failure worth a message. */
function isUniqueViolation(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    (e as { code?: string }).code === "P2002"
  );
}

export async function createDiscount(formData: FormData) {
  await requireAdmin();
  const parsed = readForm(formData);
  if (!parsed.ok) back({ d: parsed.error });

  try {
    await prisma.discountCode.create({ data: parsed.data });
  } catch (e) {
    if (isUniqueViolation(e)) back({ d: "code_taken" });
    throw e;
  }
  revalidateDiscountViews();
  back({ d: "created", code: parsed.data.code });
}

export async function updateDiscount(id: string, formData: FormData) {
  await requireAdmin();
  const parsed = readForm(formData);
  if (!parsed.ok) back({ d: parsed.error });

  try {
    await prisma.discountCode.update({ where: { id }, data: parsed.data });
  } catch (e) {
    if (isUniqueViolation(e)) back({ d: "code_taken" });
    throw e;
  }
  revalidateDiscountViews();
  back({ d: "saved", code: parsed.data.code });
}

export async function toggleDiscount(id: string, active: boolean) {
  await requireAdmin();
  await prisma.discountCode.update({ where: { id }, data: { active } });
  revalidateDiscountViews();
}

/**
 * Delete a code that was never used. A code with orders against it is refused:
 * deleting it would null out `Order.discountCodeId` and quietly rewrite why
 * those sales were cheaper than the list price. Deactivating retires it just as
 * effectively and keeps the attribution.
 */
export async function deleteDiscount(id: string) {
  await requireAdmin();
  const used = await prisma.order.count({ where: { discountCodeId: id } });
  if (used > 0) {
    await prisma.discountCode.update({ where: { id }, data: { active: false } });
    revalidateDiscountViews();
    back({ d: "used", n: String(used) });
  }
  await prisma.discountCode.delete({ where: { id } });
  revalidateDiscountViews();
  back({ d: "deleted" });
}
