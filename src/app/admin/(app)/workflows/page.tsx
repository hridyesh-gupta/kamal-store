import { Play, Save, Trash2 } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { loadRules } from "@/lib/workflows";
import { listPreviews, recoveredSince } from "@/lib/campaigns";
import { DAILY_CAP, mailConfigured } from "@/lib/mail";
import { formatMoney } from "@/lib/money";
import { fmtAge } from "@/lib/admin-format";
import {
  clearPreviewLog,
  runAutomationNow,
  saveAutomationSettings,
} from "@/app/actions/workflow-actions";
import { PageHeader, Panel, SectionLayout } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";
import { Notice } from "@/components/admin/emails/notice";
import { RuleRow } from "@/components/admin/workflows/rule-row";
import { TimerPanel } from "@/components/admin/workflows/timer-panel";

export const metadata = { title: "Workflows" };

// The screen is long by nature — every switch, every rule and the timer's
// health all belong on one page — so the rail is how you get to the one you
// came for without scrolling past the rest.
const NAV = [
  { id: "controls", label: "Master controls" },
  { id: "run", label: "Run now" },
  { id: "rules", label: "Rules" },
  { id: "rehearsal", label: "Dry run log" },
  { id: "timer", label: "Timer" },
];

const MESSAGES: Record<string, { text: string; tone: "ok" | "warn" | "bad" }> = {
  "rule-saved": { text: "Rule saved. It uses the new setting from now on.", tone: "ok" },
  "settings-saved": { text: "Automation settings saved.", tone: "ok" },
  "unknown-rule": { text: "That rule doesn't exist.", tone: "warn" },
  "blocked-disabled": {
    text: "Automation is switched off, so nothing ran. Turn on the master switch first.",
    tone: "warn",
  },
  "blocked-unconfigured": {
    text: "Email isn't set up (RESEND_API_KEY / MAIL_FROM_ADDR), so nothing ran.",
    tone: "bad",
  },
};

export default async function AdminWorkflows({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; n?: string }>;
}) {
  const { msg, n } = await searchParams;

  const [settings, rules, previews, recovered] = await Promise.all([
    getSettings(),
    loadRules(),
    listPreviews(25),
    recoveredSince(),
  ]);
  const configured = mailConfigured();

  const notice =
    msg === "ran"
      ? { text: `Ran everything. ${n ?? "0"} emails went out.`, tone: "ok" as const }
      : msg === "ran-dry"
        ? {
            text: `Rehearsal done. ${n ?? "0"} emails would have gone out - read them below, then switch dry run off when you are happy.`,
            tone: "ok" as const,
          }
        : msg === "previews-cleared"
          ? { text: `Cleared ${n ?? "0"} rehearsal entries.`, tone: "ok" as const }
          : msg
            ? MESSAGES[msg]
            : undefined;

  return (
    <div>
      <PageHeader
        title="Workflows"
        subtitle="Everything the store does on its own. Every switch and every number lives here, so changing how it behaves never needs a code change."
      />

      {/* Kept above the rail: a warning about email being off applies to every
          section below it, so it should not be something you scroll to. */}
      {(notice || !configured) && (
        <div className="mb-6 flex flex-col gap-3">
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          {!configured && (
            <Notice tone="bad">
              Email isn&apos;t configured, so nothing can send. Add
              RESEND_API_KEY and MAIL_FROM_ADDR.
            </Notice>
          )}
        </div>
      )}

      <SectionLayout nav={<SectionNav items={NAV} />}>
        <div className="flex flex-col gap-6">
      {/* --- The three switches ------------------------------------------- */}
      <Panel
        id="controls"
        title="Master controls"
        desc="The switches that sit in front of every rule below."
      >
        <form action={saveAutomationSettings} className="flex flex-col gap-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={settings.autoEmailsEnabled}
              className="mt-1 h-4 w-4 accent-[#c026a0]"
            />
            <span>
              <span className="block text-sm font-semibold text-[var(--admin-text)]">
                Automation on
              </span>
              <span className="block text-sm text-[var(--admin-muted)]">
                With this off, nothing runs at all, whatever the rules say and
                whatever the timer does. This is your emergency stop, and it
                needs no deploy.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              name="dryRun"
              defaultChecked={settings.autoEmailsDryRun}
              className="mt-1 h-4 w-4 accent-[#c026a0]"
            />
            <span>
              <span className="block text-sm font-semibold text-[var(--admin-text)]">
                Dry run (rehearse, send nothing)
              </span>
              <span className="block text-sm text-[var(--admin-muted)]">
                Works out exactly who it would email and writes it down below
                without sending. Leave this on for the first week so you can read
                the emails before your customers do.
              </span>
            </span>
          </label>

          <div className="w-full sm:w-64">
            <Field
              label="Automation's share of the daily budget"
              hint={`Out of ${DAILY_CAP} emails a day. The rest stays reserved for product launches and receipts, so a busy day of abandoned carts can never eat it.`}
            >
              <Input
                name="dailyCap"
                type="number"
                min={0}
                max={DAILY_CAP}
                defaultValue={settings.autoEmailsDailyCap}
              />
            </Field>
          </div>

          <div>
            <SubmitButton icon={<Save size={15} />} pendingLabel="Saving...">
              Save controls
            </SubmitButton>
          </div>
        </form>
      </Panel>

      {/* --- Run now ------------------------------------------------------- */}
      <Panel
        id="run"
        title="Run now"
        desc="Runs every enabled rule immediately. This is the same code the timer calls, so it is also how you check the automation works before handing it to a schedule."
      >
        <div className="flex flex-wrap items-center gap-4">
          <form action={runAutomationNow}>
            <SubmitButton
              icon={<Play size={15} />}
              pendingLabel="Running..."
              disabled={!settings.autoEmailsEnabled || !configured}
            >
              Run now
            </SubmitButton>
          </form>
          {!settings.autoEmailsEnabled && (
            <span className="text-sm text-[var(--admin-muted)]">
              Switch automation on above to enable this.
            </span>
          )}
          {settings.autoEmailsDryRun && settings.autoEmailsEnabled && (
            <span className="text-sm font-semibold text-[#8a6d00]">
              Dry run is on, so this will send nothing.
            </span>
          )}
        </div>

        <div className="mt-4 rounded-xl bg-[var(--admin-hover)] px-4 py-3 text-sm text-[var(--admin-muted)]">
          <b className="text-[var(--admin-text)]">
            Recovered so far: {recovered.count}
          </b>{" "}
          {recovered.count === 1 ? "order" : "orders"} worth{" "}
          {formatMoney(recovered.inr, "INR")} + {formatMoney(recovered.usd, "USD")}.
          These are people who got a recovery email and then paid, so this is the
          number that says whether any of this was worth building.
        </div>
      </Panel>

      {/* --- The rules ----------------------------------------------------- */}
      <div id="rules">
        <h2 className="mb-1 text-base font-bold text-[var(--admin-text)]">
          Rules
        </h2>
        <p className="mb-3 text-sm text-[var(--admin-muted)]">
          They run in this order every time. Rescuing stuck payments goes first
          on purpose: it can move an order out of a group before the reminders
          look at it, which is exactly the point.
        </p>
        <div className="flex flex-col gap-3">
          {rules.map((rule) => (
            <RuleRow key={rule.key} rule={rule} />
          ))}
        </div>
      </div>

      {/* --- Rehearsal log -------------------------------------------------- */}
      <Panel
        id="rehearsal"
        title="What dry run decided to send"
        desc="Emails the automation worked out but held back. Read a few, and when they look right, switch dry run off."
      >
        {previews.length === 0 ? (
          <p className="text-sm text-[var(--admin-muted)]">
            Nothing rehearsed yet. Press Run now with dry run switched on.
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {previews.map((p) => (
                <li
                  key={`${p.orderId}-${p.kind}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] px-4 py-2.5 text-sm"
                >
                  <span className="truncate font-medium text-[var(--admin-text)]">
                    {p.email}
                  </span>
                  <span className="text-xs text-[var(--admin-muted)]">
                    {p.kind.replace(/_/g, " ")} · decided {fmtAge(p.sentAt)}
                  </span>
                </li>
              ))}
            </ul>
            <form action={clearPreviewLog} className="mt-4">
              <SubmitButton
                icon={<Trash2 size={15} />}
                pendingLabel="Clearing..."
                variant="outline"
                size="sm"
              >
                Clear the log
              </SubmitButton>
            </form>
          </>
        )}
      </Panel>

      <div id="timer">
        <TimerPanel
          lastSeenAt={settings.cronLastSeenAt}
          secretSet={Boolean(process.env.CRON_SECRET)}
        />
      </div>
        </div>
      </SectionLayout>
    </div>
  );
}
