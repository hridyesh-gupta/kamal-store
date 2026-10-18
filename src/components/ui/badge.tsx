import { cn } from "@/lib/utils";

// Small status chip used in admin lists. Soft pill styling to match the
// dashboard theme.
//
// The colours come from --badge-* tokens (globals.css) rather than being
// written here: the light palette is dark text on a translucent tint, and on a
// dark panel that reads as an unlabelled smudge, so the dark theme redefines
// every pair. The label never wraps — "Link opened" broke across two lines in
// a narrow table column.
export function Badge({
  children,
  color = "pink",
  className,
}: {
  children: React.ReactNode;
  color?: "pink" | "yellow" | "purple" | "green" | "black" | "white";
  className?: string;
}) {
  const colors: Record<string, string> = {
    pink: "bg-[var(--badge-pink-bg)] text-[var(--badge-pink-fg)]",
    yellow: "bg-[var(--badge-yellow-bg)] text-[var(--badge-yellow-fg)]",
    purple: "bg-[var(--badge-purple-bg)] text-[var(--badge-purple-fg)]",
    green: "bg-[var(--badge-green-bg)] text-[var(--badge-green-fg)]",
    black: "bg-[var(--admin-text)] text-[var(--admin-panel)]",
    white: "bg-[var(--badge-white-bg)] text-[var(--badge-white-fg)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold",
        colors[color],
        className
      )}
    >
      {children}
    </span>
  );
}
