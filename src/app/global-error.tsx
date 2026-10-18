"use client";

import "./globals.css";
import { mabry } from "./fonts";
import { StatusCard, STATUS_BUTTON } from "@/components/store/status-card";

// The last resort, for when the root layout itself fails — usually because
// the database can't be reached. It replaces that layout entirely, styles and
// font included, so it brings its own; and with no settings there is nothing
// to draw the store's header from, so the page keeps the rest of its framing.
export default function GlobalError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="en" className={`${mabry.variable} h-full`}>
      <body
        className="store-root flex min-h-full flex-col bg-[var(--store-bg)] text-[var(--store-fg)]"
        data-theme="dark"
      >
        <title>Something went wrong</title>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
          <StatusCard
            label="Error"
            title="Something went wrong"
            actions={
              <button
                type="button"
                onClick={() => unstable_retry()}
                className={STATUS_BUTTON.primary}
              >
                Try again
              </button>
            }
          >
            The store couldn&apos;t load. Try again in a moment.
          </StatusCard>
        </main>
      </body>
    </html>
  );
}
