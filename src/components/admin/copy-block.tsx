"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

/**
 * A command you are meant to run somewhere else, with a button that copies it.
 *
 * These commands are long, contain a project id and a region, and are typed
 * into a different window entirely. Selecting one by hand across a scrolling
 * code block is exactly where a character goes missing and the command fails
 * for a reason that has nothing to do with the store.
 */
export function CopyBlock({
  command,
  label,
}: {
  command: string;
  /** Announced to screen readers, so several blocks on a page stay distinct. */
  label: string;
}) {
  const [copied, setCopied] = useState(false);

  // Clear the confirmation on its own, and cancel the timer if the block goes
  // away first so it never sets state on something unmounted.
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
    } catch {
      // Clipboard access can be refused (an insecure origin, a browser
      // setting). Selecting the text is the fallback, so say so rather than
      // failing silently.
      setCopied(false);
      window.prompt("Copy this command:", command);
    }
  }

  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-xl bg-[var(--admin-hover)] p-3 pr-24 text-xs leading-relaxed text-[var(--admin-text)]">
        {command}
      </pre>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy the ${label} command`}
        className="absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-panel)] px-2.5 py-1.5 text-xs font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-bg)]"
      >
        {copied ? (
          <>
            <Check size={13} /> Copied
          </>
        ) : (
          <>
            <Copy size={13} /> Copy
          </>
        )}
      </button>
    </div>
  );
}
