"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import {
  buttonClasses,
  type Size,
  type Variant,
} from "@/components/ui/button";

/** The one spinner every "this is running" affordance in the admin uses. */
export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" aria-hidden />;
}

/**
 * A submit button that turns into a spinner while its form's server action is
 * running, so a slow save never looks like a frozen page.
 *
 * useFormStatus reads the nearest <form> in the *React* tree, so this has to be
 * rendered inside the form it submits — though it can sit anywhere in the DOM
 * within it, including a fixed-position bar (see StickySave).
 */
export function SubmitButton({
  children,
  pendingLabel,
  icon,
  variant,
  size,
  className,
  disabled,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  icon?: React.ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending}
      className={buttonClasses({ variant, size, className })}
    >
      {pending ? <Spinner /> : icon}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

/** Same idea for icon-only submits (the section reorder arrows). */
export function IconSubmitButton({
  children,
  label,
  className,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-label={label}
      aria-busy={pending}
      disabled={pending || disabled}
      className={className}
    >
      {pending ? <Spinner size={16} /> : children}
    </button>
  );
}
