"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { reconcileOrderById, reconcileStuckOrders } from "@/lib/reconcile";

/**
 * The "Check with Razorpay" button behind the Help screen's unsettled-orders
 * check. Runs the reconciliation and reports the tally back in the URL, so the
 * result survives the redirect without needing anywhere to store it.
 */
export async function reconcileNow() {
  await requireAdmin();

  const report = await reconcileStuckOrders();

  // Anything rescued becomes a real, paid sale: the money screens are stale.
  if (report.rescued > 0) {
    revalidatePath("/admin");
    revalidatePath("/admin/sales");
    revalidatePath("/admin/analytics/sales");
  }
  revalidatePath("/admin/help");

  const params = new URLSearchParams({
    reconciled: "1",
    checked: String(report.checked),
    rescued: String(report.rescued),
    failed: String(report.failed),
    refunded: String(report.refunded),
    abandoned: String(report.abandoned),
    unknown: String(report.unknown),
    ...(report.skippedReason ? { skipped: report.skippedReason } : {}),
  });
  redirect(`/admin/help?${params.toString()}#payments`);
}

/**
 * "Check with Razorpay" for a single order, from its own screen. The verdict
 * comes back in the URL, the same way the batch run reports itself.
 */
export async function checkOrderNow(orderId: string) {
  await requireAdmin();

  const outcome = await reconcileOrderById(orderId);

  // A rescued order is a real sale now: every money screen is stale.
  if (outcome === "rescued") {
    revalidatePath("/admin");
    revalidatePath("/admin/sales");
    revalidatePath("/admin/analytics/sales");
  }
  revalidatePath(`/admin/sales/${orderId}`);
  redirect(`/admin/sales/${orderId}?checked=${outcome}`);
}
