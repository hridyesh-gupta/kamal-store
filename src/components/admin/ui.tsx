// Page-level building blocks shared by the admin screens, in the soft
// dashboard theme (rounded panels, --admin-* tokens, light/dark aware).

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-[var(--admin-text)]">{title}</h1>
        {subtitle && (
          <p className="mt-1 max-w-2xl text-sm text-[var(--admin-muted)]">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function Panel({
  id,
  title,
  desc,
  children,
  className,
}: {
  /** Set when a SectionNav needs to scroll to this panel. */
  id?: string;
  title?: string;
  desc?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 ${
        className ?? ""
      }`}
    >
      {title && (
        <h2 className="text-base font-bold text-[var(--admin-text)]">{title}</h2>
      )}
      {desc && (
        <p className="mt-1 text-sm text-[var(--admin-muted)]">{desc}</p>
      )}
      {(title || desc) && <div className="h-4" />}
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-10 text-center text-sm text-[var(--admin-muted)]">
      {children}
    </div>
  );
}

export function Row({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-3 ${
        className ?? ""
      }`}
    >
      {children}
    </div>
  );
}

/**
 * Two-column shell for the long editors: content on the left, a sticky
 * SectionNav rail on the right. On small screens the rail flips above the
 * content (hence flex-col-reverse) and becomes a scrollable strip.
 * The bottom padding keeps the floating save button off the last field.
 */
export function SectionLayout({
  children,
  nav,
}: {
  children: React.ReactNode;
  nav: React.ReactNode;
}) {
  return (
    <div className="flex flex-col-reverse gap-6 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 pb-24">{children}</div>
      {nav}
    </div>
  );
}

/** A titled panel that a SectionNav item can scroll to. */
export function FormSection({
  id,
  title,
  desc,
  children,
}: {
  id: string;
  title?: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="flex flex-col gap-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5"
    >
      {(title || desc) && (
        <div>
          {title && (
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              {title}
            </h2>
          )}
          {desc && (
            <p className="mt-1 text-sm text-[var(--admin-muted)]">{desc}</p>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** Headline number with an optional caption, used across the report screens. */
export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4">
      <div className="text-sm font-medium text-[var(--admin-muted)]">{label}</div>
      <div className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
        {value}
      </div>
      {sub && <div className="text-xs text-[var(--admin-muted)]">{sub}</div>}
    </div>
  );
}
