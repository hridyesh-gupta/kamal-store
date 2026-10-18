"use server";

import { prisma } from "@/lib/prisma";
import { plainText } from "@/lib/rich-text";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatStartingPrice, resolvePrice } from "@/lib/money";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  mailConfigured,
  remainingToday,
  sendBatch,
  storeUrl,
  unsubscribeUrl,
  unsubscribeHeaders,
} from "@/lib/mail";
import { launchEmail } from "@/lib/email-templates";

// Announcements are driven from the centralised Emails screen, so every
// outcome (sent / capped / nothing pending / error) reports back there.
function back(_id: string, params: Record<string, string>) {
  const q = new URLSearchParams(params).toString();
  redirect(`/admin/emails?tab=announcements&${q}`);
}

/**
 * Send the launch email for a product to the next batch of subscribers who
 * haven't received it yet, capped by the store's remaining daily budget.
 * Manual, per-product, and resumable across days.
 */
export async function announceProduct(id: string) {
  await requireAdmin();

  if (!mailConfigured()) back(id, { announce: "unconfigured" });

  const remaining = await remainingToday();
  if (remaining <= 0) back(id, { announce: "exhausted" });

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) redirect("/admin/products");

  // Subscribers who already got this product's launch email are excluded.
  const already = await prisma.emailEvent.findMany({
    where: { productId: id, kind: "launch" },
    select: { subscriberId: true },
  });
  const alreadyIds = already
    .map((a) => a.subscriberId)
    .filter((x): x is string => Boolean(x));

  const candidates = await prisma.subscriber.findMany({
    where: {
      unsubscribedAt: null,
      ...(alreadyIds.length ? { id: { notIn: alreadyIds } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: remaining,
  });
  if (candidates.length === 0) back(id, { announce: "none" });

  const settings = await getSettings();
  // The list is INR-first, but a product priced only in dollars is quoted in
  // dollars rather than announced to everyone as free.
  const launchPrice = resolvePrice(product, "INR");
  const priceLabel = formatStartingPrice(launchPrice, product.payWhatYouWant);
  const productUrl = `${storeUrl()}/l/${product.slug}`;

  const emails = candidates.map((sub) => {
    const tpl = launchEmail({
      storeName: settings.storeName,
      storeUrl: storeUrl(),
      unsubscribeUrl: unsubscribeUrl(sub.unsubscribeToken),
      productName: product.name,
      // The summary is rich text on the product page; an email template
      // renders it as one line of copy, so it goes in flattened.
      productSummary: plainText(product.summary, 200),
      priceLabel,
      productUrl,
      coverImageUrl: product.coverImageUrl,
      accentColor: product.accentColor,
    });
    return {
      to: sub.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      headers: unsubscribeHeaders(sub.unsubscribeToken),
      // The subscriber + product pair is both the cap entry and the record
      // that stops this person being emailed about this product again.
      meta: { kind: "launch" as const, subscriberId: sub.id, productId: id },
    };
  });

  try {
    await sendBatch(settings.storeName, emails);
  } catch (e) {
    console.error("launch batch failed", e);
    back(id, { announce: "error" });
    return;
  }

  if (!product.announcedAt) {
    await prisma.product.update({
      where: { id },
      data: { announcedAt: new Date() },
    });
  }

  revalidatePath(`/admin/products/${id}`);
  revalidatePath("/admin/emails");
  back(id, { announce: "sent", n: String(candidates.length) });
}
