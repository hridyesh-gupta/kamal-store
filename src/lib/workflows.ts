import { prisma } from "./prisma";
import type { TemplateKey } from "./campaign-templates";

/**
 * The automation rules, and their defaults.
 *
 * Every number a person might want to change lives in the database, not in
 * code: changing "wait an hour" to "wait two hours" should be a text box and a
 * Save, not a rebuild and a redeploy. Rows are seeded from this list on first
 * read, so a fresh store works before anyone opens the Workflows screen, and a
 * rule added here later appears without a second database change.
 */

export type RuleKey =
  | "reconcile"
  | "abandoned_cart"
  | "payment_failed"
  | "cart_discount"
  | "stop_chasing"
  | "weekly_summary";

export type RuleSpec = {
  key: RuleKey;
  name: string;
  /** What it does, in the words the Workflows screen shows. */
  desc: string;
  /** What its wait time means. These are not all "delay before sending". */
  delayLabel: string;
  defaultDelayMinutes: number;
  defaultEnabled: boolean;
  /** Blank when the rule sends nothing to customers. */
  templateKey?: TemplateKey;
  /** Who receives it, for the "sends email?" column. */
  sends: "nobody" | "customer" | "you";
};

const DAY = 24 * 60;

export const RULE_SPECS: RuleSpec[] = [
  {
    key: "reconcile",
    name: "Rescue stuck payments",
    desc:
      "Asks Razorpay about every unpaid order and delivers anything that was really paid. The only email it causes is the receipt that buyer was already owed, so it is safe to leave on.",
    delayLabel: "Wait before checking an order",
    defaultDelayMinutes: 15,
    defaultEnabled: true,
    sends: "nobody",
  },
  {
    key: "abandoned_cart",
    name: "Abandoned checkout reminder",
    desc:
      "Emails people who filled in their details and left without paying. Only fires once Razorpay has confirmed no payment was attempted.",
    delayLabel: "Wait after they left",
    defaultDelayMinutes: 60,
    defaultEnabled: true,
    templateKey: "abandoned_cart",
    sends: "customer",
  },
  {
    key: "payment_failed",
    name: "Payment failed reminder",
    desc:
      "Emails people whose card was declined. They wanted to buy and could not, so this is help rather than marketing.",
    delayLabel: "Wait after the decline",
    defaultDelayMinutes: 60,
    defaultEnabled: true,
    templateKey: "payment_failed",
    sends: "customer",
  },
  {
    key: "cart_discount",
    name: "Second reminder with discount",
    desc:
      "A follow-up to people who got the first reminder and still have not paid. Off by default: two emails to a stranger is a judgement call about your brand, and it gives away money.",
    delayLabel: "Wait after the first reminder",
    defaultDelayMinutes: DAY,
    defaultEnabled: false,
    templateKey: "cart_discount",
    sends: "customer",
  },
  {
    key: "stop_chasing",
    name: "Stop chasing old carts",
    desc:
      "How old a cart can be before the reminders above leave it alone. Nothing is deleted or changed; it just stops being chased.",
    delayLabel: "Give up after",
    defaultDelayMinutes: 30 * DAY,
    defaultEnabled: true,
    sends: "nobody",
  },
  {
    key: "weekly_summary",
    name: "Weekly summary to you",
    desc:
      "One email to you with the week's sales, abandoned carts and anything recovered. Goes to your contact address, never to a customer.",
    delayLabel: "Send at most once every",
    defaultDelayMinutes: 7 * DAY,
    defaultEnabled: true,
    sends: "you",
  },
];

export const RULE_KEYS = RULE_SPECS.map((r) => r.key);

export function ruleSpec(key: RuleKey): RuleSpec {
  // RULE_SPECS covers every RuleKey, so this always finds one.
  return RULE_SPECS.find((r) => r.key === key)!;
}

export function isRuleKey(v: string): v is RuleKey {
  return RULE_SPECS.some((r) => r.key === v);
}

export type Rule = RuleSpec & {
  enabled: boolean;
  delayMinutes: number;
  lastRunAt: Date | null;
  lastRunNote: string;
};

/** Every rule, seeding any row that does not exist yet. */
export async function loadRules(): Promise<Rule[]> {
  const rows = await prisma.workflowRule.findMany();
  const have = new Set(rows.map((r) => r.key));
  const missing = RULE_SPECS.filter((s) => !have.has(s.key));

  if (missing.length > 0) {
    await prisma.workflowRule.createMany({
      data: missing.map((s) => ({
        key: s.key,
        enabled: s.defaultEnabled,
        delayMinutes: s.defaultDelayMinutes,
        templateKey: s.templateKey ?? "",
      })),
      skipDuplicates: true,
    });
  }

  const all = missing.length > 0 ? await prisma.workflowRule.findMany() : rows;
  // Ordered by the code list so the screen never reshuffles after an edit.
  return RULE_SPECS.map((spec) => {
    const row = all.find((r) => r.key === spec.key);
    return {
      ...spec,
      enabled: row?.enabled ?? spec.defaultEnabled,
      delayMinutes: row?.delayMinutes ?? spec.defaultDelayMinutes,
      lastRunAt: row?.lastRunAt ?? null,
      lastRunNote: row?.lastRunNote ?? "",
    };
  });
}

export async function loadRuleMap(): Promise<Record<RuleKey, Rule>> {
  const rules = await loadRules();
  return Object.fromEntries(rules.map((r) => [r.key, r])) as Record<
    RuleKey,
    Rule
  >;
}

/** Record what a rule just did, so the screen can show it did anything at all. */
export async function noteRun(key: RuleKey, note: string): Promise<void> {
  const spec = ruleSpec(key);
  await prisma.workflowRule.upsert({
    where: { key },
    update: { lastRunAt: new Date(), lastRunNote: note.slice(0, 300) },
    create: {
      key,
      enabled: spec.defaultEnabled,
      delayMinutes: spec.defaultDelayMinutes,
      templateKey: spec.templateKey ?? "",
      lastRunAt: new Date(),
      lastRunNote: note.slice(0, 300),
    },
  });
}

/** "2 hours", "30 days" - a minute count in words. */
export function formatDelay(minutes: number): string {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  if (minutes < DAY) {
    const h = Math.round(minutes / 60);
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const d = Math.round(minutes / DAY);
  return `${d} day${d === 1 ? "" : "s"}`;
}

/**
 * Has the scheduler called recently enough to believe it is still working?
 *
 * Generous compared with the 15-minute schedule, so one slow or skipped run
 * never cries wolf. The real signal this catches is a timer that has stopped
 * altogether - a changed URL, a revoked permission, a deleted job - which would
 * otherwise just look like a quiet week.
 */
export function timerLooksAlive(lastSeenAt: Date | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - lastSeenAt.getTime() < 60 * 60 * 1000;
}
