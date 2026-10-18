"use client";

import Link from "next/link";
import { useStoreChrome } from "@/components/store/store-chrome";
import { StoreHeaderView } from "@/components/store/store-header-view";
import { StoreFooterView } from "@/components/store/store-footer-view";
import { StatusCard, STATUS_BUTTON } from "@/components/store/status-card";

// The storefront's error page, for anything that throws while a page renders.
// An error boundary has to be a client component, so the header and footer
// come from the data the root layout hands down rather than their server
// versions. Errors in the root layout itself go to global-error.tsx.
export default function ErrorPage({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const chrome = useStoreChrome();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
      {chrome && <StoreHeaderView chrome={chrome} detectCurrency={false} />}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <StatusCard
          label="Error"
          title="Something went wrong"
          actions={
            <>
              <button
                type="button"
                onClick={() => unstable_retry()}
                className={STATUS_BUTTON.primary}
              >
                Try again
              </button>
              <Link href="/" className={STATUS_BUTTON.secondary}>
                Back to store
              </Link>
            </>
          }
        >
          This page couldn&apos;t load. Try again, or come back in a moment.
        </StatusCard>
      </main>
      {chrome && <StoreFooterView chrome={chrome} />}
    </div>
  );
}
