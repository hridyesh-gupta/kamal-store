import { prisma } from "./prisma";
import { formatMoney } from "./money";
import { getSettings } from "./settings";
import { reconcileStuckOrders } from "./reconcile";
import { weeklySummaryEmail } from "./email-templates";
import {
  listRecipients,
  listSecondReminderOrders,
  recoveredSince,
  RECOVERY_KINDS,
  sendCampaign,
  type Audience,
} from "./campaigns";
import { loadRuleMap, noteRun, type Rule, type RuleKey } from "./workflows";
import {
  DAILY_CAP,
  mailConfigured,
  remainingToday,
  sendEmail,
  storeUrl,
  utcDayStart,
} from "./mail";
import type { Currency } from "./constants";

/**
 * Everything the store does on its own.
 *
 * One function, called two ways: by the Run now button and by the scheduler.
 * That is deliberate - a button that runs different code from the timer is a
 * button that tests nothing.
 *
 * Three switches sit in front of it. The master switch stops everything. Dry
 * run makes it decide and write down what it would send without sending.
 * And automation gets its own slice of the daily email budget, so a bad day of
 * abandoned carts can never eat the quota reserved for a product launch.
 */

export type RuleResult = {
  key: RuleKey;
  name: string;
  note: string;
  /** Emails actually sent (or, in dry run, would have been). */
  count: number;
};

export type AutomationReport = {
  ran: boolean;
  dryRun: boolean;
  /** Why nothing ran, when nothing ran. */
  blocked?: "disabled" | "unconfigured";
  results: RuleResult[];
  budgetLeft: number;
};

/** Campaign kinds, for counting what automation has already spent today. */
const CAMPAIGN_KINDS = [
  "abandoned_cart",
  "payment_failed",
  "cart_discount",
  "delivery_resend",
  "weekly_summary",
];

/**
 * How many emails automation may still send today.
 *
 * The smaller of what the store has left overall and what automation's own
 * slice has left. Both matter: the first protects Resend's limit, the second
 * protects your launches from your automation.
 */
async function automationBudget(slice: number): Promise<number> {
  const [storeLeft, usedByAutomation] = await Promise.all([
    remainingToday(),
    prisma.emailEvent.count({
      where: {
        sentAt: { gte: utcDayStart() },
        status: "sent",
        kind: { in: CAMPAIGN_KINDS },
      },
    }),
  ]);
  return Math.max(0, Math.min(storeLeft, slice - usedByAutomation));
}

/** Run one recovery rule over its audience. */
async function runRecoveryRule(
  rule: Rule,
  audience: Audience,
  maxAgeMinutes: number,
  budget: number,
  dryRun: boolean
): Promise<RuleResult> {
  const base = { key: rule.key, name: rule.name };
  if (budget <= 0) {
    return { ...base, note: "Today's automation budget is used up.", count: 0 };
  }

  const templateKey = rule.templateKey!;
  const recipients = await listRecipients(audience, templateKey, {
    minAgeMinutes: rule.delayMinutes,
    maxAgeMinutes,
  });
  const due = recipients.filter((r) => !r.skip).slice(0, budget);
  if (due.length === 0) {
    return { ...base, note: "Nobody was due.", count: 0 };
  }

  const outcome = await sendCampaign({
    audience,
    templateKey,
    orderIds: due.map((r) => r.orderId),
    subject: "",
    bodyHtml: "",
    dryRun,
  });

  const verb = dryRun ? "Would have emailed" : "Emailed";
  return {
    ...base,
    note: outcome.error
      ? `Sending failed (${outcome.error}).`
      : `${verb} ${outcome.sent}.`,
    count: outcome.sent,
  };
}

/** The second reminder, which only ever follows a first one. */
async function runSecondReminder(
  rule: Rule,
  budget: number,
  dryRun: boolean
): Promise<RuleResult> {
  const base = { key: rule.key, name: rule.name };
  if (budget <= 0) {
    return { ...base, note: "Today's automation budget is used up.", count: 0 };
  }

  const hours = Math.max(1, Math.round(rule.delayMinutes / 60));
  const ids = (await listSecondReminderOrders(hours)).slice(0, budget);
  if (ids.length === 0) {
    return { ...base, note: "Nobody was due.", count: 0 };
  }

  const outcome = await sendCampaign({
    audience: "abandoned",
    templateKey: "cart_discount",
    orderIds: ids,
    subject: "",
    bodyHtml: "",
    dryRun,
  });

  const verb = dryRun ? "Would have emailed" : "Emailed";
  return {
    ...base,
    note: outcome.error
      ? `Sending failed (${outcome.error}).`
      : `${verb} ${outcome.sent}.`,
    count: outcome.sent,
  };
}

/** The owner's weekly digest. Never goes to a customer. */
async function runWeeklySummary(
  rule: Rule,
  budget: number,
  dryRun: boolean
): Promise<RuleResult> {
  const base = { key: rule.key, name: rule.name };
  const settings = await getSettings();
  const to = settings.contactEmail.trim();

  if (!to) {
    return {
      ...base,
      note: "No contact email set in Settings, so there is nowhere to send it.",
      count: 0,
    };
  }
  // The wait is "at most once every N", not "N after the trigger".
  const dueAt = rule.lastRunAt
    ? rule.lastRunAt.getTime() + rule.delayMinutes * 60 * 1000
    : 0;
  if (Date.now() < dueAt) {
    return { ...base, note: "Not due yet.", count: 0 };
  }
  if (budget <= 0) {
    return { ...base, note: "Today's automation budget is used up.", count: 0 };
  }

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [paid, abandoned, recovered, recoveryEmails] = await Promise.all([
    prisma.order.findMany({
      where: { status: "paid", paidAt: { gte: weekAgo } },
      select: { amount: true, currency: true },
    }),
    prisma.order.findMany({
      where: {
        status: "created",
        parentOrderId: null,
        createdAt: { gte: weekAgo },
      },
      select: { amount: true, currency: true },
    }),
    recoveredSince(weekAgo),
    prisma.emailEvent.count({
      where: {
        sentAt: { gte: weekAgo },
        status: "sent",
        kind: { in: RECOVERY_KINDS },
      },
    }),
  ]);

  const total = (rows: { amount: number; currency: string }[], c: Currency) =>
    rows.filter((r) => r.currency === c).reduce((a, r) => a + r.amount, 0);
  const label = (rows: { amount: number; currency: string }[]) =>
    [
      formatMoney(total(rows, "INR"), "INR"),
      formatMoney(total(rows, "USD"), "USD"),
    ].join(" + ");

  // A rehearsal must not stamp lastRunAt: doing so would make the digest "not
  // due" for another week, and the first real one would never go out.
  if (dryRun) {
    return { ...base, note: `Would have emailed the summary to ${to}.`, count: 1 };
  }

  const tpl = weeklySummaryEmail({
    storeName: settings.storeName,
    storeUrl: storeUrl(),
    paidCount: paid.length,
    revenueLabel: label(paid),
    abandonedCount: abandoned.length,
    uncollectedLabel: label(abandoned),
    recoveredCount: recovered.count,
    recoveredLabel: [
      formatMoney(recovered.inr, "INR"),
      formatMoney(recovered.usd, "USD"),
    ].join(" + "),
    recoveryEmailsSent: recoveryEmails,
  });

  try {
    await sendEmail(settings.storeName, {
      to,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      meta: { kind: "weekly_summary" as never },
    });
  } catch (e) {
    console.error("weekly summary failed", e);
    return { ...base, note: "Sending failed. Check the logs.", count: 0 };
  }
  return { ...base, note: `Summary emailed to ${to}.`, count: 1 };
}

/**
 * Run every enabled rule once.
 *
 * Rules run in order and share one budget, which is why reconciliation goes
 * first: it can move an order out of an audience before the reminder rules
 * look at it, which is exactly the point.
 */
export async function runAutomation(): Promise<AutomationReport> {
  const settings = await getSettings();
  const dryRun = settings.autoEmailsDryRun;

  if (!settings.autoEmailsEnabled) {
    return { ran: false, dryRun, blocked: "disabled", results: [], budgetLeft: 0 };
  }
  if (!mailConfigured()) {
    return {
      ran: false,
      dryRun,
      blocked: "unconfigured",
      results: [],
      budgetLeft: 0,
    };
  }

  const rules = await loadRuleMap();
  const results: RuleResult[] = [];
  let budget = await automationBudget(
    Math.min(settings.autoEmailsDailyCap, DAILY_CAP)
  );

  // 1. Reconcile first: it is the rule every email rule depends on.
  if (rules.reconcile.enabled) {
    const report = await reconcileStuckOrders();
    const note =
      report.skippedReason === "unconfigured"
        ? "Razorpay isn't set up."
        : `Checked ${report.checked}, rescued ${report.rescued}, marked ${report.failed} failed.`;
    await noteRun("reconcile", note);
    results.push({
      key: "reconcile",
      name: rules.reconcile.name,
      note,
      count: report.rescued,
    });
  }

  const maxAge = rules.stop_chasing.enabled
    ? rules.stop_chasing.delayMinutes
    : Number.MAX_SAFE_INTEGER;

  // 2. The two first-contact reminders.
  for (const [key, audience] of [
    ["abandoned_cart", "abandoned"],
    ["payment_failed", "failed"],
  ] as const) {
    const rule = rules[key];
    if (!rule.enabled) continue;
    const result = await runRecoveryRule(rule, audience, maxAge, budget, dryRun);
    budget -= result.count;
    await noteRun(key, result.note);
    results.push(result);
  }

  // 3. The follow-up, off unless switched on.
  if (rules.cart_discount.enabled) {
    const result = await runSecondReminder(rules.cart_discount, budget, dryRun);
    budget -= result.count;
    await noteRun("cart_discount", result.note);
    results.push(result);
  }

  // 4. Your own digest.
  if (rules.weekly_summary.enabled) {
    const result = await runWeeklySummary(rules.weekly_summary, budget, dryRun);
    budget -= result.count;
    if (!dryRun && result.count > 0) await noteRun("weekly_summary", result.note);
    results.push(result);
  }

  return { ran: true, dryRun, results, budgetLeft: Math.max(0, budget) };
}
