/** The two buttons a status page offers, in the store's own styles. */
export const STATUS_BUTTON = {
  primary:
    "inline-flex items-center justify-center bg-pink px-5 py-2.5 text-base font-bold text-black transition-opacity hover:opacity-90",
  secondary:
    "inline-flex items-center justify-center border border-[var(--store-line)] px-5 py-2.5 text-base font-semibold transition-colors hover:bg-[var(--store-fg)] hover:text-[var(--store-bg)]",
};

/**
 * The card the 404 and error pages are built from: one bordered card with a
 * title block and a body separated by a rule, the framing the product page
 * and the policy pages use. No hooks, so the error page — a client component
 * — can use it as well.
 */
export function StatusCard({
  label,
  title,
  children,
  actions,
}: {
  label: string;
  title: string;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <article className="w-full border border-[var(--store-line)]">
      <div className="px-5 py-5 sm:px-6 sm:py-6">
        <p className="text-sm font-medium text-[var(--store-fg-mute)]">{label}</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
          {title}
        </h1>
      </div>
      <div className="border-t border-[var(--store-line)] px-5 py-5 sm:px-6 sm:py-6">
        <p className="text-lg text-[var(--store-fg-soft)]">{children}</p>
        <div className="mt-5 flex flex-wrap gap-3">{actions}</div>
      </div>
    </article>
  );
}
