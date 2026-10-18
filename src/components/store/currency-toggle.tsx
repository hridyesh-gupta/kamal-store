"use client";

import { useTransition } from "react";
import { setCurrencyAction } from "@/app/actions/currency-actions";
import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/constants";

export function CurrencyToggle({ current }: { current: Currency }) {
  const [pending, startTransition] = useTransition();

  function choose(value: "inr" | "usd") {
    startTransition(() => setCurrencyAction(value));
  }

  return (
    <div
      className={cn(
        "inline-flex gum-border rounded-[var(--radius-gum)] overflow-hidden text-sm font-semibold",
        pending && "opacity-60"
      )}
    >
      <button
        type="button"
        onClick={() => choose("inr")}
        className={cn(
          "px-2.5 py-1 cursor-pointer",
          current === "INR" ? "bg-black text-[var(--store-fg)]" : "bg-card text-black"
        )}
      >
        ₹ INR
      </button>
      <button
        type="button"
        onClick={() => choose("usd")}
        className={cn(
          "px-2.5 py-1 cursor-pointer border-l border-black",
          current === "USD" ? "bg-black text-[var(--store-fg)]" : "bg-card text-black"
        )}
      >
        $ USD
      </button>
    </div>
  );
}
