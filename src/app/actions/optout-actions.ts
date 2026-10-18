"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

/**
 * Undo a buyer opt-out, for anyone who clicked the footer link by mistake.
 *
 * No admin check: the token in the link is the authorisation, exactly as with
 * the mailing-list unsubscribe. It can only ever re-enable emails for the one
 * buyer whose token it is.
 */
export async function resumeBuyerEmails(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!token) redirect("/");

  const buyer = await prisma.buyer.findUnique({
    where: { optOutToken: token },
    select: { id: true },
  });
  if (buyer) {
    await prisma.buyer.update({
      where: { id: buyer.id },
      data: { emailOptOut: false },
    });
  }

  redirect(`/unsubscribe/buyer/${encodeURIComponent(token)}?resumed=1`);
}
