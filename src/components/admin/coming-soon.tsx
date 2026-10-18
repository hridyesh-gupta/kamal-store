import { Sparkles } from "lucide-react";

// Placeholder screen for sidebar tabs that exist in the reference dashboard but
// aren't built yet. Keeps the navigation complete without faking functionality.
export function ComingSoon({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-10 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#ff90e8]/15 text-[#c026a0]">
        <Sparkles size={26} />
      </span>
      <h1 className="text-2xl font-bold text-[var(--admin-text)]">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-[var(--admin-muted)]">
        {description ?? "This feature is on the way."}
      </p>
      <span className="mt-5 rounded-full bg-[var(--admin-hover)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
        Coming soon
      </span>
    </div>
  );
}
