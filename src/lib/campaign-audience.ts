import type { TemplateKey } from "./campaign-templates";

/**
 * The shapes and labels the Send screen needs, kept apart from the sending
 * engine on purpose.
 *
 * `campaigns.ts` reaches prisma, reconciliation and fulfilment, which reach
 * `revalidatePath`. None of that can be bundled into a client component, and
 * the checkbox list is a client component. So the vocabulary lives here and the
 * machinery lives there.
 */

export type Audience = "abandoned" | "failed" | "paid";

export const AUDIENCES: {
  value: Audience;
  label: string;
  /** The Order.status this audience is drawn from. */
  status: string;
  help: string;
  defaultTemplate: TemplateKey;
}[] = [
  {
    value: "abandoned",
    label: "Abandoned checkouts",
    status: "created",
    help: "Filled in their details, then left without paying.",
    defaultTemplate: "abandoned_cart",
  },
  {
    value: "failed",
    label: "Failed payments",
    status: "failed",
    help: "Tried to pay and the bank declined it.",
    defaultTemplate: "payment_failed",
  },
  {
    value: "paid",
    label: "Paying customers",
    status: "paid",
    help: "Already bought. Use this to resend files, not to sell.",
    defaultTemplate: "delivery_resend",
  },
];

export function isAudience(v: string): v is Audience {
  return AUDIENCES.some((a) => a.value === v);
}

export function audienceMeta(v: Audience) {
  // AUDIENCES covers every Audience value, so this always finds one.
  return AUDIENCES.find((a) => a.value === v)!;
}

/** Why somebody on the list cannot be emailed right now. */
export type SkipReason =
  | "opted-out"
  | "already-sent"
  | "bought-since"
  | "no-email";

export const SKIP_LABELS: Record<SkipReason, string> = {
  "opted-out": "asked not to be emailed",
  "already-sent": "already had this email",
  "bought-since": "has bought it since",
  "no-email": "no email address",
};

export type CampaignRecipient = {
  orderId: string;
  email: string;
  name: string;
  productName: string;
  productSlug: string;
  amount: number;
  currency: string;
  createdAt: Date;
  /** Null when this person can be emailed. */
  skip: SkipReason | null;
};
