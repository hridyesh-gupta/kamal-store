"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

// Undo button on the unsubscribe confirmation. Shows its own progress since
// the page it sits on has no other feedback.
export function ResubscribeButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--store-fg)] px-5 py-2.5 text-sm font-semibold text-[var(--store-bg)] transition-colors hover:bg-[var(--store-fg-soft)] disabled:cursor-not-allowed disabled:opacity-70"
    >
      {pending && <Loader2 size={15} className="animate-spin" aria-hidden />}
      {pending ? "Resubscribing…" : "Resubscribe"}
    </button>
  );
}
