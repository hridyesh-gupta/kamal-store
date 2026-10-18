"use client";

import { Check } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Spinner } from "./submit-button";

/**
 * Floating save button for the long editors (settings, product, scenario).
 * It lives inside the form — so it submits it and can read useFormStatus — but
 * is pinned to the viewport, so nothing has to be scrolled to to be saved.
 */
export function StickySave({
  label = "Save changes",
  pendingLabel = "Saving…",
}: {
  label?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <div className="fixed bottom-5 right-5 z-30 sm:bottom-7 sm:right-7">
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#ff90e8] px-6 py-3 text-sm font-bold text-black shadow-[0_8px_28px_rgba(0,0,0,0.22)] transition-colors hover:bg-[#ff4dd8] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {pending ? <Spinner size={16} /> : <Check size={16} />}
        {pending ? pendingLabel : label}
      </button>
    </div>
  );
}
