import type { Badge } from "@/components/ui/badge";

/**
 * The four states an Order can be in, in one place.
 *
 * Before reconciliation existed, "created" was a dumping ground: an order that
 * was never paid for, one whose card was declined, and one that *was* paid but
 * whose webhook never landed all looked identical. Nothing ever wrote "failed".
 * `reconcile.ts` is what now tells those apart, and these are the words the
 * whole admin uses for the result.
 */
export type OrderStatus = "created" | "paid" | "failed" | "refunded";

type BadgeColor = NonNullable<Parameters<typeof Badge>[0]["color"]>;

export type OrderStatusMeta = {
  value: OrderStatus;
  /** Column/badge wording. "Abandoned", not "created" — nobody reads a status enum. */
  label: string;
  /** One plain sentence for filter dropdowns and empty states. */
  help: string;
  color: BadgeColor;
};

export const ORDER_STATUSES: OrderStatusMeta[] = [
  {
    value: "paid",
    label: "Paid",
    help: "Money received and files delivered.",
    color: "green",
  },
  {
    value: "created",
    label: "Abandoned",
    help: "Checkout started but no payment was ever attempted.",
    color: "yellow",
  },
  {
    value: "failed",
    label: "Failed",
    help: "Payment was attempted and declined.",
    color: "pink",
  },
  {
    value: "refunded",
    label: "Refunded",
    help: "Paid, then the money was returned.",
    color: "white",
  },
];

const BY_VALUE = new Map(ORDER_STATUSES.map((s) => [s.value, s]));

/** Never throws: an unknown status from the database still renders as itself. */
export function orderStatusMeta(status: string): OrderStatusMeta {
  return (
    BY_VALUE.get(status as OrderStatus) ?? {
      value: status as OrderStatus,
      label: status,
      help: "",
      color: "white",
    }
  );
}

export function isOrderStatus(value: string): value is OrderStatus {
  return BY_VALUE.has(value as OrderStatus);
}

/**
 * How long an unpaid order is left alone before anything treats it as
 * abandoned. Someone who clicked Buy ninety seconds ago is still typing their
 * card number, not a lost sale — reconciling or emailing them would be wrong.
 */
export const SETTLING_MINUTES = 15;

export function settledBefore(now = new Date()): Date {
  return new Date(now.getTime() - SETTLING_MINUTES * 60 * 1000);
}
