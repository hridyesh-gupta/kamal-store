"use client";

import { useActionState } from "react";
import {
  subscribeAction,
  type SubscribeState,
} from "@/app/actions/subscribe-actions";

// Email capture in the store header. Posts to the subscribe server action,
// which stores the subscriber and sends a welcome email.
export function SubscribeForm() {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(
    subscribeAction,
    {}
  );

  if (state.ok) {
    return (
      <div className="text-sm font-medium text-[var(--store-fg-soft)]">
        <p>{state.message ?? "You're subscribed! 🎉"}</p>
        <p className="mt-1 text-xs text-[var(--store-fg-faint)]">
          Check your Promotions tab if you don&apos;t see the welcome
          email in your inbox.
        </p>
      </div>
    );
  }

  return (
    <form
      action={action}
      className="flex w-full flex-col gap-1 sm:w-auto sm:items-end"
    >
      <div className="flex w-full items-center">
        <input
          type="email"
          name="email"
          required
          placeholder="Your email address"
          className="h-11 w-full flex-1 rounded-none border border-[var(--store-line-soft)] bg-transparent px-3.5 text-base text-[var(--store-fg)] placeholder:text-[var(--store-fg-faint)] focus:border-[var(--store-line)] focus:outline-none sm:w-64 sm:flex-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-11 flex-shrink-0 rounded-none border border-l-0 border-[var(--store-line-soft)] bg-[var(--store-fg)] px-5 text-base font-medium text-[var(--store-bg)] transition-colors hover:bg-[var(--store-fg-soft)] disabled:opacity-60"
        >
          {pending ? "…" : "Subscribe"}
        </button>
      </div>
      {state.error && <p className="text-xs text-red-400">{state.error}</p>}
    </form>
  );
}
