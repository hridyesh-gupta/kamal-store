"use server";

import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  mailConfigured,
  remainingToday,
  sendEmail,
  storeUrl,
  unsubscribeUrl,
  unsubscribeHeaders,
} from "@/lib/mail";
import { welcomeEmail } from "@/lib/email-templates";
import { LIMITS, clientIp, hitAll, waitMessage } from "@/lib/rate-limit";

export type SubscribeState = { ok?: boolean; message?: string; error?: string };

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function subscribeAction(
  _prev: SubscribeState,
  formData: FormData
): Promise<SubscribeState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address." };

  // Open by design, so cap it per IP on two windows at once. The daily bucket
  // is the one that matters: it keeps a stranger from feeding junk addresses
  // through the welcome email and burning the day's send quota (DAILY_CAP)
  // before real subscribers get anything. Resubmitting an address that is
  // already active is already a no-op, so nobody can be mail-bombed by repeat
  // submissions of their own address.
  const ip = await clientIp();
  const gate = hitAll([
    { key: `subscribe:h:${ip}`, limit: LIMITS.subscribePerIpHour },
    { key: `subscribe:d:${ip}`, limit: LIMITS.subscribePerIpDay },
  ]);
  if (!gate.ok) {
    return { error: `Too many signups from here. Try again in ${waitMessage(gate.retryAfter)}.` };
  }

  const existing = await prisma.subscriber.findUnique({ where: { email } });

  // Already an active subscriber — nothing to do, don't re-send a welcome.
  if (existing && !existing.unsubscribedAt) {
    return { ok: true, message: "You're already on the list! 🎉" };
  }

  const subscriber = existing
    ? await prisma.subscriber.update({
        where: { email },
        data: { unsubscribedAt: null },
      })
    : await prisma.subscriber.create({ data: { email } });

  // Send a welcome email when configured and within the daily cap. Failure to
  // send never fails the subscription itself.
  if (mailConfigured() && (await remainingToday()) > 0) {
    try {
      const settings = await getSettings();
      const tpl = welcomeEmail({
        storeName: settings.storeName,
        storeUrl: storeUrl(),
        unsubscribeUrl: unsubscribeUrl(subscriber.unsubscribeToken),
      });
      await sendEmail(settings.storeName, {
        to: subscriber.email,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
        headers: unsubscribeHeaders(subscriber.unsubscribeToken),
        meta: { kind: "welcome", subscriberId: subscriber.id },
      });
    } catch (e) {
      console.error("welcome email failed", e);
    }
  }

  revalidatePath("/admin/emails");
  return { ok: true, message: "You're subscribed! 🎉" };
}

/**
 * Undo an unsubscribe straight from the confirmation page. The unsubscribe
 * token already identifies the subscriber, so they never retype their address
 * — and no welcome email is sent, since they were on the list moments ago.
 */
export async function resubscribeAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (token) {
    await prisma.subscriber.updateMany({
      where: { unsubscribeToken: token },
      data: { unsubscribedAt: null },
    });
    revalidatePath("/admin/emails");
  }
  redirect(`/unsubscribe/${encodeURIComponent(token)}?resubscribed=1`);
}
