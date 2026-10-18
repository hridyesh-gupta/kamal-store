import Link from "next/link";
import { Mail, Users, Inbox } from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  DAILY_CAP,
  remainingToday,
  sentToday,
  sentTodayByKind,
  sentLastDaysByKind,
  mailConfigured,
} from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { loadTemplates } from "@/lib/campaign-templates";
import {
  AUDIENCES,
  audienceMeta,
  isAudience,
  listRecipients,
  listSecondReminderOrders,
  SKIP_LABELS,
  type Audience,
  type CampaignRecipient,
} from "@/lib/campaigns";
import { sendSecondReminders } from "@/app/actions/email-actions";
import { PageHeader, Panel } from "@/components/admin/ui";
import { QuotaCard } from "@/components/admin/quota-card";
import { SubmitButton } from "@/components/admin/submit-button";
import { Field, Input } from "@/components/ui/input";
import {
  EmailTabNav,
  parseTab,
  tabLabel,
} from "@/components/admin/emails/tab-nav";
import { Notice } from "@/components/admin/emails/notice";
import { AnnouncementsTab } from "@/components/admin/emails/announcements-tab";
import { TemplatesTab } from "@/components/admin/emails/templates-tab";
import { SubscribersTab } from "@/components/admin/emails/subscribers-tab";
import { tableNav } from "@/lib/table-params";
import { SendTab } from "@/components/admin/emails/send-tab";

// The open tab goes in the title too, so several Emails tabs can be told apart.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const { tab } = await searchParams;
  return { title: `Emails · ${tabLabel(parseTab(tab))}` };
}

function Stat({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4">
      <div className="flex items-start justify-between">
        <span className="text-sm font-medium text-[var(--admin-muted)]">
          {label}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff90e8]/15 text-[#c026a0]">
          {icon}
        </span>
      </div>
      <div className="mt-2 text-2xl font-bold text-[var(--admin-text)]">
        {value}
      </div>
      {sub && (
        <div className="mt-1 text-xs text-[var(--admin-muted)]">{sub}</div>
      )}
    </div>
  );
}

const TEMPLATE_MESSAGES: Record<string, { text: string; tone: "ok" | "warn" }> =
  {
    saved: { text: "Wording saved. New sends use it from now on.", tone: "ok" },
    reset: { text: "Put back to the wording it shipped with.", tone: "ok" },
    tested: { text: "Test email sent. Check your inbox.", tone: "ok" },
    empty: { text: "A subject and a body are both needed.", tone: "warn" },
    unknown: { text: "That template doesn't exist.", tone: "warn" },
    "bad-email": { text: "That doesn't look like an email address.", tone: "warn" },
    unconfigured: {
      text: "Email isn't set up yet (RESEND_API_KEY / MAIL_FROM_ADDR).",
      tone: "warn",
    },
    "send-failed": { text: "Sending failed. Check the logs.", tone: "warn" },
    created: {
      text: "Template created, pre-filled so you have something to edit.",
      tone: "ok",
    },
    deleted: { text: "Template deleted.", tone: "ok" },
    builtin: {
      text: "Built-in templates can't be deleted, because automation rules point at them.",
      tone: "warn",
    },
  };

/** Turn the skip counts in the URL back into one plain sentence. */
function describeSend(params: Record<string, string | undefined>): string | null {
  const sent = Number(params.sent);
  if (!Number.isFinite(sent)) return null;

  const reasons: string[] = [];
  const labels: Record<string, string> = {
    ...SKIP_LABELS,
    "no-quota": "over today's budget",
    settled: "turned out to be settled",
  };
  for (const [key, label] of Object.entries(labels)) {
    const n = Number(params[`sk_${key}`]);
    if (Number.isFinite(n) && n > 0) reasons.push(`${n} ${label}`);
  }

  const head = `Sent ${sent} ${sent === 1 ? "email" : "emails"}.`;
  return reasons.length > 0 ? `${head} Skipped: ${reasons.join(", ")}.` : head;
}

type Params = {
  tab?: string;
  audience?: string;
  tpl?: string;
  key?: string;
  err?: string;
  second?: string;
  sent?: string;
  [k: string]: string | undefined;
};

export default async function AdminEmails({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  const tab = parseTab(params.tab);
  const configured = mailConfigured();

  // Each list on the Subscribers tab pages independently.
  const subscriberNav = tableNav({
    basePath: "/admin/emails",
    searchParams: params,
    sorts: { joined: "desc" },
    defaultSort: "joined",
    prefix: "s",
  });
  const optOutNav = tableNav({
    basePath: "/admin/emails",
    searchParams: params,
    sorts: { joined: "desc" },
    defaultSort: "joined",
    prefix: "o",
  });

  const [
    activeSubscribers,
    products,
    launchEvents,
    remaining,
    usedToday,
    byKind,
    byKindMonth,
    settings,
    optedOutBuyers,
    optedOutTotal,
    subscribers,
    subscriberTotal,
    unsubscribedCount,
  ] = await Promise.all([
    // Ids only, and all of them: the announcement counts below need every
    // active subscriber, and the list itself is fetched a page at a time.
    prisma.subscriber.findMany({
      where: { unsubscribedAt: null },
      select: { id: true },
    }),
    prisma.product.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        coverImageUrl: true,
        accentColor: true,
        published: true,
        archived: true,
        announcedAt: true,
      },
    }),
    prisma.emailEvent.findMany({
      where: { kind: "launch" },
      select: { productId: true, subscriberId: true },
    }),
    remainingToday(),
    sentToday(),
    sentTodayByKind(),
    sentLastDaysByKind(30),
    getSettings(),
    prisma.buyer.findMany({
      where: { emailOptOut: true },
      select: { id: true, email: true },
      orderBy: { createdAt: "desc" },
      skip: optOutNav.params.skip,
      take: optOutNav.params.take,
    }),
    prisma.buyer.count({ where: { emailOptOut: true } }),
    prisma.subscriber.findMany({
      orderBy: { createdAt: "desc" },
      skip: subscriberNav.params.skip,
      take: subscriberNav.params.take,
    }),
    prisma.subscriber.count(),
    prisma.subscriber.count({ where: { unsubscribedAt: { not: null } } }),
  ]);

  const activeIds = activeSubscribers.map((s) => s.id);
  const activeCount = activeIds.length;

  // Who already received each product's launch email (per-product dedupe).
  const sentByProduct = new Map<string, Set<string>>();
  for (const e of launchEvents) {
    if (!e.productId || !e.subscriberId) continue;
    const set = sentByProduct.get(e.productId) ?? new Set<string>();
    set.add(e.subscriberId);
    sentByProduct.set(e.productId, set);
  }

  const announcementRows = products.map((p) => {
    const sent = sentByProduct.get(p.id) ?? new Set<string>();
    const pending = activeIds.filter((id) => !sent.has(id)).length;
    return {
      ...p,
      alreadyEmailed: sent.size,
      pending,
      batch: Math.min(pending, remaining),
    };
  });

  const monthTotal = Object.values(byKindMonth).reduce((a, b) => a + b, 0);
  // Every kind, not the top few: a breakdown that hides part of itself does not
  // add up to the number above it, and which part it hid changed between loads.
  const monthBreakdown = Object.entries(byKindMonth)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([kind, n]) => `${n} ${kind.replace(/_/g, " ")}`)
    .join(" · ");

  // --- Template selection --------------------------------------------------
  const audience: Audience = isAudience(params.audience ?? "")
    ? (params.audience as Audience)
    : "abandoned";
  const meta = audienceMeta(audience);
  const templates = await loadTemplates();

  // ?key= picks the template on both tabs. Falling back to the audience's own
  // default means arriving at Send manually always lands on the right wording,
  // and a deleted template never leaves the screen blank.
  const chosen = params.key
    ? templates.find((t) => t.key === params.key)
    : undefined;
  const template =
    chosen ??
    templates.find((t) => t.key === meta.defaultTemplate) ??
    templates[0];

  // Only the send tab needs these, and both are real queries.
  let recipients: CampaignRecipient[] = [];
  let secondDue: string[] = [];
  if (tab === "send") {
    [recipients, secondDue] = await Promise.all([
      listRecipients(audience, template.key),
      listSecondReminderOrders(24),
    ]);
  }

  const sendMessage = describeSend(params);
  const templateMessage = params.tpl
    ? TEMPLATE_MESSAGES[params.tpl]
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Emails"
        subtitle={`Everything your store sends comes out of one ${DAILY_CAP}/day budget, and nobody is emailed twice about the same thing.`}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={<Users size={18} />}
          label="Active subscribers"
          value={activeCount.toLocaleString("en-IN")}
          sub={`${unsubscribedCount} unsubscribed`}
        />
        <QuotaCard
          remaining={remaining}
          usedToday={usedToday}
          byKind={byKind}
        />
        <Stat
          icon={<Mail size={18} />}
          label="Products announced"
          value={`${products.filter((p) => p.announcedAt).length} / ${products.length}`}
          sub="launch emails started"
        />
        <Stat
          icon={<Inbox size={18} />}
          label="Emails sent"
          value={monthTotal.toLocaleString("en-IN")}
          sub={monthBreakdown ? `last 30 days · ${monthBreakdown}` : "last 30 days"}
        />
      </div>

      {!configured && (
        <Notice tone="bad">
          Email isn&apos;t configured. Add RESEND_API_KEY and MAIL_FROM_ADDR to
          enable sending.
        </Notice>
      )}
      {templateMessage && (
        <Notice tone={templateMessage.tone}>{templateMessage.text}</Notice>
      )}
      {params.err === "none-selected" && (
        <Notice tone="warn">Nobody was ticked, so nothing was sent.</Notice>
      )}
      {params.second === "none" && (
        <Notice tone="warn">
          Nobody is due a second reminder yet. They need to have had the first
          one at least 24 hours ago and still not paid.
        </Notice>
      )}
      {sendMessage && <Notice tone="ok">{sendMessage}</Notice>}

      <EmailTabNav current={tab} />

      {tab === "announcements" && (
        <AnnouncementsTab
          rows={announcementRows}
          configured={configured}
          remaining={remaining}
        />
      )}

      {tab === "templates" && (
        <TemplatesTab
          templates={templates}
          selected={template}
          adminEmail={settings.contactEmail}
          configured={configured}
        />
      )}

      {tab === "subscribers" && (
        <SubscribersTab
          subscribers={subscribers}
          subscriberTotal={subscriberTotal}
          subscriberNav={subscriberNav}
          optedOutBuyers={optedOutBuyers}
          optedOutTotal={optedOutTotal}
          optOutNav={optOutNav}
        />
      )}

      {tab === "send" && (
        <div className="flex flex-col gap-6">
          <Panel
            title="Who do you want to email?"
            desc="Pick a group, tick the people, then write the message. Anyone who cannot be emailed is greyed out with the reason."
          >
            <div className="flex flex-wrap gap-2">
              {AUDIENCES.map((a) => (
                <Link
                  key={a.value}
                  href={`/admin/emails?tab=send&audience=${a.value}`}
                  scroll={false}
                  title={a.help}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                    a.value === audience
                      ? "bg-[#ff90e8] text-black"
                      : "bg-[var(--admin-hover)] text-[var(--admin-muted)]"
                  }`}
                >
                  {a.label}
                </Link>
              ))}
            </div>
            <p className="mt-3 text-sm text-[var(--admin-muted)]">{meta.help}</p>

            <div className="mt-4 border-t border-[var(--admin-border)] pt-4">
              <p className="mb-2 text-sm font-medium text-[var(--admin-text)]">
                Which email?
              </p>
              <div className="flex flex-wrap gap-2">
                {templates.map((t) => (
                  <Link
                    key={t.key}
                    href={`/admin/emails?tab=send&audience=${audience}&key=${t.key}`}
                    scroll={false}
                    className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                      t.key === template.key
                        ? "bg-[var(--admin-text)] text-[var(--admin-panel)]"
                        : "bg-[var(--admin-hover)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {t.name}
                  </Link>
                ))}
              </div>
              <p className="mt-2 text-xs text-[var(--admin-muted)]">
                Switching changes who is greyed out below: nobody is sent the
                same email twice, and that is tracked per email, not per person.
              </p>
            </div>
          </Panel>

          {/*
            Same reason as the template editor: the compose box is seeded by
            defaultValue, so it has to be a new element when the wording behind
            it changes. Keying on the audience too clears any ticked people,
            which is the safe behaviour - a selection made against one group
            should not carry over to another where different rows are eligible.
          */}
          <SendTab
            key={`${audience}:${template.key}`}
            audience={audience}
            templateKey={template.key}
            templateName={template.name}
            subject={template.subject}
            bodyHtml={template.bodyHtml}
            recipients={recipients}
            configured={configured}
            remaining={remaining}
          />

          {audience === "abandoned" && (
            <Panel
              title="Second reminder"
              desc="Goes only to people who already received the first reminder at least this many hours ago and still have not paid. Never to the whole list."
            >
              <form
                action={sendSecondReminders}
                className="flex flex-wrap items-end gap-3"
              >
                <div className="w-32">
                  <Field label="Hours since first">
                    <Input
                      name="hours"
                      type="number"
                      min={1}
                      defaultValue={24}
                    />
                  </Field>
                </div>
                <div className="w-48">
                  <Field label="Discount code">
                    <Input name="discountCode" placeholder="COMEBACK20" />
                  </Field>
                </div>
                <SubmitButton
                  pendingLabel="Sending..."
                  disabled={!configured || secondDue.length === 0}
                >
                  Send second reminder to {secondDue.length}
                </SubmitButton>
              </form>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
