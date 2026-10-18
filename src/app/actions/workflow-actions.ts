"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { runAutomation } from "@/lib/automation";
import { clearPreviews } from "@/lib/campaigns";
import { isRuleKey, ruleSpec } from "@/lib/workflows";
import { DAILY_CAP } from "@/lib/mail";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

function back(params: Record<string, string>): never {
  revalidatePath("/admin/workflows");
  redirect(`/admin/workflows?${new URLSearchParams(params).toString()}`);
}

/** Save one rule's on/off switch and its wait time. */
export async function saveRule(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "key");
  if (!isRuleKey(key)) back({ msg: "unknown-rule" });

  const spec = ruleSpec(key);
  const raw = Number(str(formData, "delayMinutes"));
  // A wait of zero would mean "email them the instant they close the tab",
  // which reads as surveillance rather than service.
  const delayMinutes =
    Number.isFinite(raw) && raw >= 1 ? Math.round(raw) : spec.defaultDelayMinutes;
  const enabled = str(formData, "enabled") === "on";

  await prisma.workflowRule.upsert({
    where: { key },
    update: { enabled, delayMinutes },
    create: {
      key,
      enabled,
      delayMinutes,
      templateKey: spec.templateKey ?? "",
    },
  });
  back({ msg: "rule-saved", key });
}

/** The master switch and dry run, plus automation's slice of the daily budget. */
export async function saveAutomationSettings(formData: FormData) {
  await requireAdmin();

  const raw = Number(str(formData, "dailyCap"));
  const dailyCap =
    Number.isFinite(raw) && raw >= 0 ? Math.min(Math.round(raw), DAILY_CAP) : 40;

  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: {
      autoEmailsEnabled: str(formData, "enabled") === "on",
      autoEmailsDryRun: str(formData, "dryRun") === "on",
      autoEmailsDailyCap: dailyCap,
    },
    create: { id: "singleton" },
  });
  back({ msg: "settings-saved" });
}

/**
 * Run everything now. Same code the scheduler calls, so this is also how you
 * test that the automation works before handing it to a timer.
 */
export async function runAutomationNow() {
  await requireAdmin();
  const report = await runAutomation();

  if (report.blocked) back({ msg: `blocked-${report.blocked}` });

  const total = report.results.reduce((a, r) => a + r.count, 0);
  revalidatePath("/admin/emails");
  revalidatePath("/admin/sales");
  back({
    msg: report.dryRun ? "ran-dry" : "ran",
    n: String(total),
  });
}

/** Empty the rehearsal log once you have read it. */
export async function clearPreviewLog() {
  await requireAdmin();
  const n = await clearPreviews();
  back({ msg: "previews-cleared", n: String(n) });
}
