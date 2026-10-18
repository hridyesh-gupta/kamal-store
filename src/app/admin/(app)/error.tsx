"use client";

import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

// An admin screen that throws while rendering. Kept inside the admin shell, so
// the sidebar still works, rather than falling through to the storefront's
// error page.
export default function AdminError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-8">
      <p className="text-sm font-medium text-[var(--admin-muted)]">Error</p>
      <h1 className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-[var(--admin-muted)]">
        This screen couldn&apos;t load. Try again, or come back in a moment.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => unstable_retry()}
          className={buttonClasses()}
        >
          Try again
        </button>
        <Link href="/admin" className={buttonClasses({ variant: "outline" })}>
          Back to Home
        </Link>
      </div>
    </div>
  );
}
