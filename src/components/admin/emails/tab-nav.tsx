import Link from "next/link";
import { cn } from "@/lib/utils";

export type EmailTab = "announcements" | "templates" | "subscribers" | "send";

const TABS: { value: EmailTab; label: string }[] = [
  { value: "announcements", label: "Product announcements" },
  { value: "templates", label: "Templates" },
  { value: "subscribers", label: "Subscribers" },
  { value: "send", label: "Send manually" },
];

export function parseTab(raw: string | undefined): EmailTab {
  return TABS.some((t) => t.value === raw)
    ? (raw as EmailTab)
    : "announcements";
}

/** A tab's name, as on its pill and in the browser tab's title. */
export function tabLabel(tab: EmailTab): string {
  return TABS.find((t) => t.value === tab)?.label ?? "Emails";
}

/**
 * Links rather than client state, so every tab is a page you can bookmark.
 *
 * scroll={false} because switching tab is not going somewhere new - it is
 * changing what is in front of you. Being thrown back to the top of the page
 * every time loses your place for no reason.
 */
export function EmailTabNav({ current }: { current: EmailTab }) {
  return (
    <nav
      aria-label="Email sections"
      className="flex flex-wrap gap-2 border-b border-[var(--admin-border)] pb-3"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.value}
          href={`/admin/emails?tab=${tab.value}`}
          scroll={false}
          aria-current={tab.value === current ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
            tab.value === current
              ? "bg-[var(--admin-text)] text-[var(--admin-panel)]"
              : "text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
