import type { Badge } from "@/components/ui/badge";

/**
 * Where a sale came from, recorded on the order when it is created.
 *
 * The whole point is to answer "what is working": a bundle that only ever
 * sells as an upsell and a bundle people seek out are the same row in every
 * revenue report otherwise. `Order.source` is a snapshot, so deleting the
 * offer later does not rewrite the history.
 */
export type OrderSource = "direct" | "upsell" | "cross_sell" | "order_bump";

type BadgeColor = NonNullable<Parameters<typeof Badge>[0]["color"]>;

export type OrderSourceMeta = {
  value: OrderSource;
  label: string;
  /** One line for the order screen and the report headings. */
  help: string;
  color: BadgeColor;
};

export const ORDER_SOURCES: OrderSourceMeta[] = [
  {
    value: "direct",
    label: "Direct",
    help: "Bought from the product page without following an offer.",
    color: "white",
  },
  {
    value: "upsell",
    label: "Upsell",
    help: "The buyer followed an upsell card to a bundle containing what they were looking at.",
    color: "pink",
  },
  {
    value: "cross_sell",
    label: "Cross-sell",
    help: "The buyer followed a cross-sell card to a different product.",
    color: "purple",
  },
  {
    value: "order_bump",
    label: "Order bump",
    help: "Ticked as an add-on inside someone else's checkout.",
    color: "yellow",
  },
];

const BY_VALUE = new Map(ORDER_SOURCES.map((s) => [s.value, s]));

/** Never throws: an unknown value from the database still renders as itself. */
export function orderSourceMeta(source: string): OrderSourceMeta {
  return (
    BY_VALUE.get(source as OrderSource) ?? {
      value: source as OrderSource,
      label: source,
      help: "",
      color: "white",
    }
  );
}

/**
 * The source to show for one order row.
 *
 * Orders placed before attribution existed carry the default "direct", and a
 * child order is an order bump whatever its column says - it was charged
 * inside someone else's payment, which is the whole definition.
 */
export function displaySource(row: {
  source: string;
  parentOrderId: string | null;
}): string {
  if (row.source !== "direct") return row.source;
  return row.parentOrderId ? "order_bump" : "direct";
}
