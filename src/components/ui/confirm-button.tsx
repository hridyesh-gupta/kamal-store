"use client";

import { useFormStatus } from "react-dom";
import { Spinner } from "@/components/admin/submit-button";

// A submit button that asks for confirmation before letting the form submit,
// then shows a spinner while the action runs (deletes hit several tables and
// are rarely instant).
export function ConfirmButton({
  children,
  message,
  pendingLabel,
  className,
}: {
  children: React.ReactNode;
  message: string;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60 ${
        className ?? ""
      }`}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {pending && <Spinner />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
