import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { storeUrl } from "@/lib/mail";
import { resubscribeAction } from "@/app/actions/subscribe-actions";
import { ResubscribeButton } from "@/components/store/resubscribe-button";

export const dynamic = "force-dynamic";

// Human-facing unsubscribe confirmation. Visiting the link immediately
// unsubscribes (single-click from the email footer) and confirms, with a
// one-click way back on for anyone who clicked it by mistake.
export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ resubscribed?: string }>;
}) {
  const { token } = await params;
  const { resubscribed } = await searchParams;
  const [settings, subscriber] = await Promise.all([
    getSettings(),
    prisma.subscriber.findUnique({ where: { unsubscribeToken: token } }),
  ]);

  // Don't re-unsubscribe the person we just put back on the list.
  const justResubscribed = resubscribed === "1" && Boolean(subscriber);
  if (subscriber && !subscriber.unsubscribedAt && !justResubscribed) {
    await prisma.subscriber.update({
      where: { id: subscriber.id },
      data: { unsubscribedAt: new Date() },
    });
  }

  const known = Boolean(subscriber);
  const title = !known
    ? "Link not recognised"
    : justResubscribed
      ? "You're back on the list 🎉"
      : "You've been unsubscribed";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--store-bg)] px-5 text-center text-[var(--store-fg)]">
      <div className="w-full max-w-md rounded-xl border border-[var(--store-line-faint)] p-8">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>

        {subscriber && (
          <p className="mt-2 text-sm text-[var(--store-fg-mute)]">{subscriber.email}</p>
        )}

        <p className="mt-3 text-[var(--store-fg-soft)]">
          {!known
            ? "This unsubscribe link is invalid or has already been used."
            : justResubscribed
              ? `You'll hear from ${settings.storeName} again whenever something new drops. You can unsubscribe any time from the footer of any email.`
              : `You won't receive any more emails from ${settings.storeName}. Clicked by mistake? Resubscribe now!`}
        </p>

        <div className="mt-6 flex flex-col items-center gap-3">
          {known && !justResubscribed && (
            <form action={resubscribeAction} className="w-full">
              <input type="hidden" name="token" value={token} />
              <ResubscribeButton />
            </form>
          )}
          <Link
            href={storeUrl()}
            className={`inline-block rounded-md px-5 py-2.5 text-sm font-semibold transition-colors ${known && !justResubscribed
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
