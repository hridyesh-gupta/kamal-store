import { Save } from "lucide-react";
import { fmtAge } from "@/lib/admin-format";
import { formatDelay, type Rule } from "@/lib/workflows";
import { saveRule } from "@/app/actions/workflow-actions";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";

const SENDS_LABEL: Record<Rule["sends"], { text: string; color: "green" | "pink" | "white" }> =
  {
    nobody: { text: "Sends nothing", color: "white" },
    customer: { text: "Emails customers", color: "pink" },
    you: { text: "Emails you", color: "green" },
  };

/**
 * One rule: what it does, whether it runs, how long it waits, what it last did.
 *
 * Each row is its own form so saving one rule cannot quietly save the others.
 */
export function RuleRow({ rule }: { rule: Rule }) {
  const sends = SENDS_LABEL[rule.sends];
  return (
    <form
      action={saveRule}
      className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
    >
      <input type="hidden" name="key" value={rule.key} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--admin-text)]">
              {rule.name}
            </span>
            <Badge color={sends.color}>{sends.text}</Badge>
            {!rule.enabled && <Badge color="white">Off</Badge>}
          </div>
          <p className="mt-1 text-sm text-[var(--admin-muted)]">{rule.desc}</p>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--admin-text)]">
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={rule.enabled}
            className="h-4 w-4 accent-[#c026a0]"
          />
          On
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-3 border-t border-[var(--admin-border)] pt-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-[var(--admin-text)]">
            {rule.delayLabel}
          </span>
          <div className="flex items-center gap-2">
            <Input
              name="delayMinutes"
              type="number"
              min={1}
              defaultValue={rule.delayMinutes}
              className="w-28"
            />
            <span className="text-sm text-[var(--admin-muted)]">
              minutes ({formatDelay(rule.delayMinutes)})
            </span>
          </div>
        </label>

        <SubmitButton
          icon={<Save size={15} />}
          pendingLabel="Saving..."
          variant="outline"
          size="sm"
        >
          Save
        </SubmitButton>
      </div>

      {rule.lastRunAt && (
        <p className="text-xs text-[var(--admin-muted)]">
          Last ran {fmtAge(rule.lastRunAt)}
          {rule.lastRunNote ? ` - ${rule.lastRunNote}` : ""}
        </p>
      )}
    </form>
  );
}
