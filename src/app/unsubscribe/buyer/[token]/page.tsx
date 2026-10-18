import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { storeUrl } from "@/lib/mail";
import { resumeBuyerEmails } from "@/app/actions/optout-actions";
import { ResubscribeButton } from "@/components/store/resubscribe-button";

export const dynamic = "force-dynamic";

/**
 * A buyer's opt-out from purchase emails.
 *
 * Separate from the mailing-list unsubscribe on purpose: a buyer never joined a
 * list, and somebody who wants no marketing may still want their receipts. This
 * link only stops the chasing emails - receipts and delivery are not marketing
 * and keep working.
 */
export default async function BuyerOptOutPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ resumed?: string }>;
}) {
  const { token } = await params;
  const { resumed } = await searchParams;
  const [settings, buyer] = await Promise.all([
    getSettings(),
    prisma.buyer.findUnique({ where: { optOutToken: token } }),
  ]);

  const justResumed = resumed === "1" && Boolean(buyer);
  // Visiting the link is the opt-out: one click from the email, no form.
  if (buyer && !buyer.emailOptOut && !justResumed) {
    await prisma.buyer.update({
      where: { id: buyer.id },
      data: { emailOptOut: true },
    });
  }

  const known = Boolean(buyer);
  const title = !known
    ? "Link not recognised"
    : justResumed
      ? "Reminders switched back on"
      : "You won't be chased again";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--store-bg)] px-5 text-center text-[var(--store-fg)]">
      <div className="w-full max-w-md rounded-xl border border-[var(--store-line-faint)] p-8">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>

        {buyer && <p className="mt-2 text-sm text-[var(--store-fg-mute)]">{buyer.email}</p>}

        <p className="mt-3 text-[var(--store-fg-soft)]">
          {!known
            ? "This link is invalid or has already been used."
            : justResumed
              ? `${settings.storeName} will email you again if you leave a purchase unfinished.`
              : `${settings.storeName} won't email you about unfinished purchases any more. Receipts and download links for anything you buy will still reach you.`}
        </p>

        <div className="mt-6 flex flex-col items-center gap-3">
          {known && !justResumed && (
            <form action={resumeBuyerEmails} className="w-full">
              <input type="hidden" name="token" value={token} />
              <ResubscribeButton />
            </form>
          )}
          <Link
            href={storeUrl()}
            className={`inline-block rounded-md px-5 py-2.5 text-sm font-semibold transition-colors ${
              known && !justResumed
                ? "border border-[var(--store-line-soft)] text-[var(--store-fg)] hover:bg-[var(--store-hover)]"
                : "bg-[var(--store-fg)] text-[var(--store-bg)] hover:bg-[var(--store-fg-soft)]"
            }`}
          >
            Back to {settings.storeName}
          </Link>
        </div>
      </div>
    </div>
  );
}
