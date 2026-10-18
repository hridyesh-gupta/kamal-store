import Link from "next/link";
import { cn } from "@/lib/utils";

export type Variant = "primary" | "dark" | "outline" | "accent" | "danger";
export type Size = "sm" | "md" | "lg";

// Admin buttons in the soft dashboard style (rounded, no hard shadow), driven
// by the --admin-* tokens so they follow the light/dark toggle.
const base =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer select-none disabled:opacity-50 disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  primary: "bg-[#ff90e8] text-black hover:bg-[#ff4dd8]",
  dark: "bg-[var(--admin-text)] text-[var(--admin-panel)] hover:opacity-90",
  outline:
    "border border-[var(--admin-border)] bg-[var(--admin-panel)] text-[var(--admin-text)] hover:bg-[var(--admin-hover)]",
  accent: "bg-[#ffc900] text-black hover:brightness-95",
  danger: "border border-[#dc341e] text-[#dc341e] hover:bg-[#dc341e]/10",
};

const sizes: Record<Size, string> = {
  sm: "text-sm px-3 py-1.5",
  md: "text-sm px-4 py-2",
  lg: "text-base px-5 py-2.5",
};

export function buttonClasses(opts?: {
  variant?: Variant;
  size?: Size;
  className?: string;
}) {
  const { variant = "primary", size = "md", className } = opts ?? {};
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return (
    <button className={buttonClasses({ variant, size, className })} {...props} />
  );
}

type LinkButtonProps = React.ComponentProps<typeof Link> & {
  variant?: Variant;
  size?: Size;
};

export function LinkButton({
  variant,
  size,
  className,
  ...props
}: LinkButtonProps) {
  return (
    <Link className={buttonClasses({ variant, size, className })} {...props} />
  );
}
