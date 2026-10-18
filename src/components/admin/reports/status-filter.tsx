import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  ORDER_STATUSES,
  isOrderStatus,
  type OrderStatus,
} from "@/lib/order-status";

export type StatusParam = OrderStatus | "all";

/**
 * Read the ?status= value off the URL.
 *
 * Defaults to paid: opening Sales has always meant "show me my sales", and an
 * unrecognised value falls back to the same place rather than showing nothing.
 */
export function parseStatusParam(raw: string | undefined): StatusParam {
  if (raw === "all") return "all";
  if (raw && isOrderStatus(raw)) return raw;
  return "paid";
}

/** Page wording per view, so each filter explains itself. */
export function statusCopy(status: StatusParam): {
  subtitle: string;
  countLabel: string;
  empty: string;
} {
  switch (status) {
    case "paid":
      return {
        subtitle:
          "Every paid order, newest first - what sold, to whom, for how much and when.",
        countLabel: "Paid sales",
        empty: "No sales yet.",
      };
    case "created":
      return {
        subtitle:
          "Abandoned checkouts: people who filled in their details and then left without paying. You have an email address for every one of them.",
        countLabel: "Abandoned carts",
        empty:
          "No abandoned checkouts. Run the Razorpay check on the Help screen if you expected some here.",
      };
    case "failed":
      return {
        subtitle:
          "Payments the bank declined. These people tried to buy from you and could not, so they are worth contacting.",
        countLabel: "Failed payments",
        empty: "No failed payments.",
      };
    case "refunded":
      return {
        subtitle: "Orders that were paid for and then refunded.",
        countLabel: "Refunds",
        empty: "No refunds.",
      };
    case "all":
      return {
        subtitle:
          "Every order in the store, whatever happened to it. Money totals still count paid orders only.",
        countLabel: "Orders",
        empty: "No orders yet.",
      };
  }
}

const TABS: { value: StatusParam; label: string; help: string }[] = [
  ...ORDER_STATUSES.map((s) => ({
    value: s.value as StatusParam,
    label: s.label,
    help: s.help,
  })),
  { value: "all", label: "All", help: "Every order, whatever its state." },
];

/**
 * Links, not a <select>: each view gets a real URL, so the Help screen can send
 * you straight to the abandoned carts and the back button behaves.
 */
export function StatusFilter({
  current,
  basePath = "/admin/sales",
}: {
  current: StatusParam;
  /** The screen the tabs belong to, so Analytics keeps you in Analytics. */
  basePath?: string;
}) {
  return (
    <nav
      aria-label="Filter orders by status"
      className="flex flex-wrap gap-2 border-b border-[var(--admin-border)] pb-3"
    >
      {TABS.map((tab) => {
        const active = tab.value === current;
        return (
          <Link
            key={tab.value}
            href={`${basePath}?status=${tab.value}`}
            scroll={false}
            title={tab.help}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
              active
                ? "bg-[var(--admin-text)] text-[var(--admin-panel)]"
                : "text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
