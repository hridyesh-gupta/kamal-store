"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { fmtAge } from "@/lib/admin-format";
import {
  SKIP_LABELS,
  type CampaignRecipient,
} from "@/lib/campaign-audience";
import { sendCampaignAction } from "@/app/actions/email-actions";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";

/**
 * Pick people, then write the email.
 *
 * Two steps rather than one screen: choosing who to email and deciding what to
 * say are different decisions, and seeing the count before you start writing is
 * what stops a message aimed at three people going to ninety.
 */
export function SendTab({
  audience,
  templateKey,
  templateName,
  subject,
  bodyHtml,
  recipients,
  configured,
  remaining,
}: {
  audience: string;
  templateKey: string;
  templateName: string;
  subject: string;
  bodyHtml: string;
  recipients: CampaignRecipient[];
  configured: boolean;
  remaining: number;
}) {
  const sendable = recipients.filter((r) => !r.skip);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [composing, setComposing] = useState(false);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allPicked = sendable.length > 0 && picked.size === sendable.length;
  const toggleAll = () =>
    setPicked(allPicked ? new Set() : new Set(sendable.map((r) => r.orderId)));

  const overQuota = Math.max(0, picked.size - remaining);

  if (recipients.length === 0) {
    return (
      <p className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-6 text-sm text-[var(--admin-muted)]">
        Nobody in this group right now.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--admin-text)]">
          <input
            type="checkbox"
            checked={allPicked}
            onChange={toggleAll}
            disabled={sendable.length === 0}
            className="h-4 w-4 accent-[#c026a0]"
          />
          Select all {sendable.length > 0 ? `(${sendable.length})` : ""}
        </label>

        <button
          type="button"
          onClick={() => setComposing(true)}
          disabled={picked.size === 0 || !configured}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--admin-text)] px-4 py-2 text-sm font-semibold text-[var(--admin-panel)] disabled:opacity-40"
        >
          <Send size={15} />
          Send email to {picked.size}
        </button>
      </div>

      <ul className="flex flex-col gap-2">
        {recipients.map((r) => {
          const blocked = Boolean(r.skip);
          return (
            <li
              key={r.orderId}
              className={`flex flex-wrap items-center gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-4 py-2.5 text-sm ${
                blocked ? "opacity-55" : ""
              }`}
            >
              <input
                type="checkbox"
                checked={picked.has(r.orderId)}
                onChange={() => toggle(r.orderId)}
                disabled={blocked}
                aria-label={`Select ${r.email}`}
                className="h-4 w-4 accent-[#c026a0]"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-[var(--admin-text)]">
                  {r.email}
                </div>
                <div className="text-xs text-[var(--admin-muted)]">
                  {r.productName} · {fmtAge(r.createdAt)}
                </div>
              </div>
              {r.skip && <Badge color="white">{SKIP_LABELS[r.skip]}</Badge>}
            </li>
          );
        })}
      </ul>

      {composing && (
        <form
          action={sendCampaignAction}
          className="flex flex-col gap-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5"
        >
          <div>
            <h3 className="text-base font-bold text-[var(--admin-text)]">
              Write the email
            </h3>
            <p className="mt-1 text-sm text-[var(--admin-muted)]">
              Starting from your <b>{templateName}</b> template. Edits here apply
              to this send only and do not change the saved template.
            </p>
          </div>

          <input type="hidden" name="audience" value={audience} />
          <input type="hidden" name="templateKey" value={templateKey} />
          {[...picked].map((id) => (
            <input key={id} type="hidden" name="orderIds" value={id} />
          ))}

          <Field label="Subject line">
            <Input name="subject" defaultValue={subject} required />
          </Field>
          <Field
            label="Body"
            hint="Placeholders like {{name}} and {{product}} are filled in per person, so one message still reads personally."
          >
            <Textarea name="bodyHtml" defaultValue={bodyHtml} rows={9} required />
          </Field>
          <Field
            label="Discount code (optional)"
            hint="Only used if your wording contains {{discount}}. Type an existing code from the Checkout screen."
          >
            <Input name="discountCode" placeholder="e.g. COMEBACK20" />
          </Field>

          <div className="rounded-xl bg-[var(--admin-hover)] px-4 py-3 text-sm text-[var(--admin-muted)]">
            Sending to <b className="text-[var(--admin-text)]">{picked.size}</b>{" "}
            {picked.size === 1 ? "person" : "people"}.
            {overQuota > 0 && (
              <>
                {" "}
                Today&apos;s budget only has {remaining} left, so {overQuota} will
                be skipped and can go out tomorrow.
              </>
            )}
            {audience !== "paid" && (
              <>
                {" "}
                Each of these orders is re-checked with Razorpay first, so anyone
                who actually paid gets their files instead of a reminder.
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <SubmitButton icon={<Send size={15} />} pendingLabel="Sending...">
              Send to {picked.size}
            </SubmitButton>
            <button
              type="button"
              onClick={() => setComposing(false)}
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
