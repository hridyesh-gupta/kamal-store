import Link from "next/link";
import { Plus, RotateCcw, Save, Send, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { PLACEHOLDERS, type CampaignTemplate } from "@/lib/campaign-templates";
import {
  newTemplate,
  removeTemplate,
  resetTemplate,
  saveTemplate,
  sendTestEmail,
} from "@/app/actions/email-actions";
import { Panel } from "@/components/admin/ui";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";

/**
 * A list down the side, one template at a time on the right.
 *
 * Every template stacked on one page meant scrolling past three long forms to
 * reach the fourth, and no obvious answer to "which one am I editing". Which
 * template is open is a URL, so the browser back button works and a saved
 * template returns you to the one you were editing.
 */
export function TemplatesTab({
  templates,
  selected,
  adminEmail,
  configured,
}: {
  templates: CampaignTemplate[];
  selected: CampaignTemplate;
  /** Prefilled into the test-send box so it is one click, not a retype. */
  adminEmail: string;
  configured: boolean;
}) {
  const builtIns = templates.filter((t) => t.isBuiltIn);
  const custom = templates.filter((t) => !t.isBuiltIn);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <TemplateSidebar
        builtIns={builtIns}
        custom={custom}
        selectedKey={selected.key}
      />
      <div id="template-editor" className="min-w-0 flex-1 scroll-mt-4">
        {/*
          key forces a fresh set of inputs when you pick another template.

          The subject and body are uncontrolled fields seeded by defaultValue,
          which React applies only when the element first mounts. Switching
          template re-renders this same component in the same position, so React
          reuses the existing <input> and <textarea> and their defaultValue is
          ignored: the heading changed while the fields still held the previous
          template's wording. Keying by template makes it a different element,
          so the fields are rebuilt with the right text.
        */}
        <TemplateEditor
          key={selected.key}
          template={selected}
          adminEmail={adminEmail}
          configured={configured}
        />
      </div>
    </div>
  );
}

function SidebarButton({
  template,
  active,
}: {
  template: CampaignTemplate;
  active: boolean;
}) {
  return (
    <Link
      href={`/admin/emails?tab=templates&key=${template.key}`}
      // Picking another template swaps the panel beside the list; jumping to the
      // top of the page would put the list you just used off screen.
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
        active
          ? "bg-[var(--admin-text)] text-[var(--admin-panel)]"
          : "text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
      )}
    >
      <span className="truncate">{template.name}</span>
      {template.isBuiltIn && !template.isDefault && (
        <span
          aria-label="edited"
          title="Edited"
          className={cn(
            "h-1.5 w-1.5 flex-shrink-0 rounded-full",
            active ? "bg-[var(--admin-panel)]" : "bg-[#c026a0]"
          )}
        />
      )}
    </Link>
  );
}

function TemplateSidebar({
  builtIns,
  custom,
  selectedKey,
}: {
  builtIns: CampaignTemplate[];
  custom: CampaignTemplate[];
  selectedKey: string;
}) {
  return (
    <nav
      aria-label="Email templates"
      className="flex w-full flex-shrink-0 flex-col gap-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-3 lg:sticky lg:top-4 lg:w-64"
    >
      <div>
        <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
          Built in
        </p>
        <div className="flex flex-col gap-1">
          {builtIns.map((t) => (
            <SidebarButton
              key={t.key}
              template={t}
              active={t.key === selectedKey}
            />
          ))}
        </div>
      </div>

      <div>
        <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
          Yours
        </p>
        {custom.length === 0 ? (
          <p className="px-3 pb-2 text-xs text-[var(--admin-muted)]">
            None yet.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {custom.map((t) => (
              <SidebarButton
                key={t.key}
                template={t}
                active={t.key === selectedKey}
              />
            ))}
          </div>
        )}
      </div>

      <form
        action={newTemplate}
        className="flex flex-col gap-2 border-t border-[var(--admin-border)] pt-3"
      >
        <Input
          name="name"
          placeholder="New template name"
          aria-label="New template name"
          maxLength={80}
          required
        />
        <SubmitButton
          icon={<Plus size={15} />}
          pendingLabel="Creating..."
          variant="outline"
          size="sm"
        >
          New template
        </SubmitButton>
      </form>
    </nav>
  );
}

function TemplateEditor({
  template: t,
  adminEmail,
  configured,
}: {
  template: CampaignTemplate;
  adminEmail: string;
  configured: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={t.name}
        desc={
          t.isBuiltIn
            ? t.isDefault
              ? "Still the wording this shipped with. Automation can send this one."
              : "You have edited this one. Automation can send it."
            : "One of yours. Available under Send manually, but automation rules can only use built-in templates."
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {t.isBuiltIn ? (
            t.isDefault ? (
              <Badge color="white">Default wording</Badge>
            ) : (
              <Badge color="pink">Edited</Badge>
            )
          ) : (
            <Badge color="purple">Yours</Badge>
          )}
        </div>

        <form action={saveTemplate} className="flex flex-col gap-4">
          <input type="hidden" name="key" value={t.key} />
          {!t.isBuiltIn && (
            <Field
              label="Template name"
              hint="Only what you see in the sidebar. Renaming is safe: the record of what this template has already sent stays attached."
            >
              <Input name="name" defaultValue={t.name} maxLength={80} required />
            </Field>
          )}
          <Field label="Subject line">
            <Input name="subject" defaultValue={t.subject} required />
          </Field>
          <Field
            label="Body"
            hint="Simple HTML. Wrap paragraphs in <p>...</p> and use <a href=&quot;{{link}}&quot;>text</a> for links. The header, footer and styling are added for you."
          >
            <Textarea
              name="bodyHtml"
              defaultValue={t.bodyHtml}
              rows={12}
              required
            />
          </Field>
          <div>
            <SubmitButton icon={<Save size={15} />} pendingLabel="Saving..." size="sm">
              Save wording
            </SubmitButton>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-[var(--admin-border)] pt-4">
          <form action={sendTestEmail} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="key" value={t.key} />
            <div className="w-full sm:w-64">
              <Field label="Send a test to">
                <Input
                  name="to"
                  type="email"
                  defaultValue={adminEmail}
                  placeholder="you@example.com"
                  required
                />
              </Field>
            </div>
            <SubmitButton
              icon={<Send size={15} />}
              pendingLabel="Sending..."
              variant="outline"
              size="sm"
              disabled={!configured}
            >
              Send test
            </SubmitButton>
          </form>

          {t.isBuiltIn && (
            <form action={resetTemplate}>
              <input type="hidden" name="key" value={t.key} />
              <SubmitButton
                icon={<RotateCcw size={15} />}
                pendingLabel="Resetting..."
                variant="outline"
                size="sm"
                // Always here, greyed out when there is nothing to undo, so the
                // way back is visible before you start editing rather than
                // appearing only once you have already changed something.
                disabled={t.isDefault}
              >
                Reset to default
              </SubmitButton>
            </form>
          )}

          {!t.isBuiltIn && (
            <form action={removeTemplate}>
              <input type="hidden" name="key" value={t.key} />
              <SubmitButton
                icon={<Trash2 size={15} />}
                pendingLabel="Deleting..."
                variant="danger"
                size="sm"
              >
                Delete
              </SubmitButton>
            </form>
          )}
        </div>

        <p className="mt-3 text-xs text-[var(--admin-muted)]">
          A test uses made-up buyer details and still counts against today&apos;s
          sending budget, because it costs the same as a real email.
          {t.isBuiltIn
            ? t.isDefault
              ? " Reset is greyed out because this is already the original wording."
              : " Reset puts the subject and body back to the original wording."
            : " Templates you write have no original to reset to, so edit or delete instead."}
        </p>
      </Panel>

      <Panel
        title="What you can drop into a template"
        desc="Type these anywhere in a subject or body. They are swapped for that person's real details when the email goes out. Anything you write that is not on this list is left alone, so a typo shows up in the test email rather than quietly deleting a sentence."
      >
        <ul className="flex flex-col gap-1.5">
          {PLACEHOLDERS.map((p) => (
            <li key={p.token} className="flex flex-wrap items-center gap-2 text-sm">
              <code className="rounded bg-[var(--admin-hover)] px-1.5 py-0.5 font-mono text-xs font-semibold text-[var(--admin-text)]">
                {p.token}
              </code>
              <span className="text-[var(--admin-muted)]">{p.label}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
