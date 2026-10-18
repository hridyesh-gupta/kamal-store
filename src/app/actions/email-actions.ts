"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { prisma } from "@/lib/prisma";
import {
  createTemplate,
  deleteTemplate,
  isTemplateKey,
  loadTemplate,
  renderTemplate,
  TEMPLATE_DEFAULTS,
} from "@/lib/campaign-templates";
import {
  isAudience,
  listSecondReminderOrders,
  sendCampaign,
  type SendOutcome,
} from "@/lib/campaigns";
import { buyerOptOutUrl, mailConfigured, sendEmail, storeUrl } from "@/lib/mail";

/** The id on the template editor panel, so a save returns you to it. */
const EDITOR = "template-editor";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

/**
 * Return to the Emails screen after an action.
 *
 * `anchor` matters on the Templates tab: a redirect always lands you at the top
 * of the page, and after saving a template that means scrolling back down past
 * the sidebar to see whether it saved. Pointing at the editor keeps you where
 * you were working.
 */
function backToEmails(
  params: Record<string, string>,
  anchor?: string
): never {
  revalidatePath("/admin/emails");
  const query = new URLSearchParams(params).toString();
  redirect(`/admin/emails?${query}${anchor ? `#${anchor}` : ""}`);
}

/** Turn a send result into URL params, so the screen can report it after the redirect. */
function outcomeParams(outcome: SendOutcome): Record<string, string> {
  const params: Record<string, string> = { sent: String(outcome.sent) };
  if (outcome.error) params.err = outcome.error;
  for (const [reason, count] of Object.entries(outcome.skipped)) {
    if (count) params[`sk_${reason}`] = String(count);
  }
  return params;
}

/** Save an edited template. Wording lives in the database so this needs no deploy. */
export async function saveTemplate(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "key");
  const existing = await loadTemplate(key);
  if (!existing) backToEmails({ tab: "templates", tpl: "unknown" }, EDITOR);

  const subject = str(formData, "subject");
  const bodyHtml = str(formData, "bodyHtml");
  if (!subject || !bodyHtml) {
    backToEmails({ tab: "templates", tpl: "empty", key }, EDITOR);
  }

  // A built-in's name is fixed: rules and screens refer to it by that name.
  const name = existing.isBuiltIn
    ? existing.name
    : str(formData, "name") || existing.name;

  await prisma.emailTemplate.upsert({
    where: { key },
    update: { name, subject, bodyHtml },
    create: { key, name, subject, bodyHtml },
  });
  backToEmails({ tab: "templates", tpl: "saved", key }, EDITOR);
}

/** Start a new template of your own, pre-filled so it is never a blank page. */
export async function newTemplate(formData: FormData) {
  await requireAdmin();
  const created = await createTemplate(str(formData, "name"));
  backToEmails({ tab: "templates", tpl: "created", key: created.key }, EDITOR);
}

/** Delete one of your own. Built-ins are refused, because rules point at them. */
export async function removeTemplate(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "key");
  const ok = await deleteTemplate(key);
  backToEmails({ tab: "templates", tpl: ok ? "deleted" : "builtin" }, EDITOR);
}

/** Put a template back to the wording it shipped with. */
export async function resetTemplate(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "key");
  // Only a built-in has a default to go back to.
  if (!isTemplateKey(key)) backToEmails({ tab: "templates", tpl: "builtin" }, EDITOR);

  const def = TEMPLATE_DEFAULTS[key];
  await prisma.emailTemplate.upsert({
    where: { key },
    update: { subject: def.subject, bodyHtml: def.bodyHtml, name: def.name },
    create: { key, ...def },
  });
  backToEmails({ tab: "templates", tpl: "reset", key }, EDITOR);
}

/**
 * Send one template to yourself, with made-up buyer details filled in.
 *
 * Worth having because a template is only really finished once you have seen it
 * in an inbox: line breaks, the button, and how the subject reads in a list.
 */
export async function sendTestEmail(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "key");
  const to = str(formData, "to");
  const saved = await loadTemplate(key);
  if (!saved) backToEmails({ tab: "templates", tpl: "unknown" }, EDITOR);
  if (!to.includes("@")) backToEmails({ tab: "templates", tpl: "bad-email", key }, EDITOR);
  if (!mailConfigured()) {
    backToEmails({ tab: "templates", tpl: "unconfigured", key }, EDITOR);
  }

  const settings = await getSettings();
  const subject = str(formData, "subject") || saved.subject;
  const bodyHtml = str(formData, "bodyHtml") || saved.bodyHtml;

  const rendered = renderTemplate(
    { subject, bodyHtml },
    {
      name: "Sam",
      product: "Your Product Name",
      price: "₹499",
      link: `${storeUrl()}/l/example-product`,
      store: settings.storeName,
      discount: "SAVE20",
    },
    { storeUrl: storeUrl(), optOutUrl: buyerOptOutUrl("test-token") }
  );

  try {
    await sendEmail(settings.storeName, {
      to,
      subject: `[Test] ${rendered.subject}`,
      html: rendered.html,
      text: rendered.text,
      // Logged as the real kind so a test still counts against the daily cap:
      // a test email costs the same quota as a real one.
      meta: { kind: key },
    });
  } catch (e) {
    console.error("test email failed", e);
    backToEmails({ tab: "templates", tpl: "send-failed", key }, EDITOR);
  }
  backToEmails({ tab: "templates", tpl: "tested", key }, EDITOR);
}

/** Send the composed email to the ticked people. */
export async function sendCampaignAction(formData: FormData) {
  await requireAdmin();

  const audience = str(formData, "audience");
  const templateKey = str(formData, "templateKey");
  if (!isAudience(audience) || !(await loadTemplate(templateKey))) {
    backToEmails({ tab: "send", err: "bad-request" });
  }

  const orderIds = formData
    .getAll("orderIds")
    .map((v) => String(v))
    .filter(Boolean);
  if (orderIds.length === 0) {
    backToEmails({ tab: "send", audience, err: "none-selected" });
  }

  const outcome = await sendCampaign({
    audience,
    templateKey,
    orderIds,
    subject: str(formData, "subject"),
    bodyHtml: str(formData, "bodyHtml"),
    discountCode: str(formData, "discountCode") || undefined,
  });

  revalidatePath("/admin/sales");
  backToEmails({ tab: "send", audience, ...outcomeParams(outcome) });
}

/**
 * The second-reminder button: goes only to people who received the first
 * reminder long enough ago and still have not paid. Never the whole list.
 */
export async function sendSecondReminders(formData: FormData) {
  await requireAdmin();

  const hoursRaw = Number(str(formData, "hours"));
  const hours = Number.isFinite(hoursRaw) && hoursRaw > 0 ? hoursRaw : 24;
  const orderIds = await listSecondReminderOrders(hours);

  if (orderIds.length === 0) {
    backToEmails({ tab: "send", second: "none" });
  }

  const outcome = await sendCampaign({
    audience: "abandoned",
    templateKey: "cart_discount",
    orderIds,
    subject: "",
    bodyHtml: "",
    discountCode: str(formData, "discountCode") || undefined,
  });

  backToEmails({ tab: "send", second: "done", ...outcomeParams(outcome) });
}
