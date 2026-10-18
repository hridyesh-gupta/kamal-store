"use client";

import { useActionState, useState } from "react";
import { Check, Copy, ShieldCheck, ShieldOff, TriangleAlert } from "lucide-react";
import {
  confirmTotpSetup,
  disableTotpAction,
  startTotpSetup,
  type SecurityState,
} from "@/app/actions/security-actions";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";
import { Notice } from "@/components/admin/emails/notice";

/** What the server knows, flattened so this component stays presentational. */
export type TotpView =
  | { status: "off" }
  | { status: "pending"; secretDisplay: string; secretRaw: string }
  | { status: "on"; confirmedLabel: string }
  | { status: "unreadable" };

/** A 6-digit box: numeric keyboard on mobile, no autofill, no autocorrect. */
function CodeField({ label, hint }: { label: string; hint?: string }) {
  return (
    <Field label={label} hint={hint} className="w-full sm:w-48">
      <Input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        placeholder="123456"
        required
        className="text-center text-lg tracking-[0.3em]"
      />
    </Field>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard blocked (insecure origin, denied permission) — the key is
          // on screen to be typed, so there is nothing to recover from.
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-hover)] hover:text-[var(--admin-text)]"
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function TotpSetup({
  view,
  qr,
}: {
  view: TotpView;
  /** Rendered on the server so the QR generator never reaches the browser. */
  qr?: React.ReactNode;
}) {
  const [startState, startForm] = useActionState<SecurityState, FormData>(
    startTotpSetup,
    {}
  );
  const [confirmState, confirmForm] = useActionState<SecurityState, FormData>(
    confirmTotpSetup,
    {}
  );
  const [disableState, disableForm] = useActionState<SecurityState, FormData>(
    disableTotpAction,
    {}
  );

  if (view.status === "unreadable") {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="bad">
          Two-factor authentication is on, but its secret can no longer be read
          on this server.
        </Notice>
        <p className="text-sm text-[var(--admin-muted)]">
          This happens when <code className="font-mono">SESSION_SECRET</code> is
          rotated: the stored code seed is encrypted with it, so the old value
          can&apos;t be unlocked. Logins are refused rather than quietly
          skipping the second factor.
        </p>
        <p className="text-sm text-[var(--admin-muted)]">
          To recover, delete the single row in the{" "}
          <code className="font-mono">AdminTotp</code> table, sign in with your
          password, and set 2FA up again from this page.
        </p>
      </div>
    );
  }

  if (view.status === "on") {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1f9d55]">
          <ShieldCheck size={16} />
          Two-factor authentication is on since {view.confirmedLabel}.
        </div>
        <p className="text-sm text-[var(--admin-muted)]">
          Signing in now asks for a 6-digit code after your password, so a
          leaked password on its own is no longer enough to get in.
        </p>

        {disableState.error && <Notice tone="bad">{disableState.error}</Notice>}
        {disableState.ok && <Notice tone="ok">{disableState.ok}</Notice>}

        <form
          action={disableForm}
          className="flex flex-col gap-3 rounded-xl border border-[var(--admin-border)] p-4"
        >
          <div>
            <h3 className="text-sm font-bold text-[var(--admin-text)]">
              Turn it off
            </h3>
            <p className="mt-1 text-sm text-[var(--admin-muted)]">
              Enter a current code to confirm it&apos;s you. Asking for the code
              here is what stops a borrowed session from quietly removing your
              second factor.
            </p>
          </div>
          <CodeField label="Current code" />
          <div>
            <SubmitButton
              variant="danger"
              icon={<ShieldOff size={15} />}
              pendingLabel="Turning off..."
            >
              Turn off 2FA
            </SubmitButton>
          </div>
        </form>
      </div>
    );
  }

  if (view.status === "pending") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-[var(--admin-muted)]">
          Scan this with Google Authenticator, 1Password, Authy, or any
          authenticator app — then type the 6-digit code it shows to finish.
          Nothing is enforced until you do, so a half-finished setup can never
          lock you out.
        </p>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="shrink-0 rounded-xl border border-[var(--admin-border)] bg-white p-3">
            {qr}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--admin-text)]">
                Can&apos;t scan it?
              </p>
              <p className="mt-1 text-sm text-[var(--admin-muted)]">
                Add the account by hand with this key. It&apos;s the same
                secret, just typed instead of photographed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="select-all break-all rounded-lg bg-[var(--admin-hover)] px-3 py-2 font-mono text-sm text-[var(--admin-text)]">
                {view.secretDisplay}
              </code>
              <CopyButton value={view.secretRaw} />
            </div>
            <p className="text-xs text-[var(--admin-muted)]">
              Time-based, 6 digits, 30-second interval — the defaults every app
              already uses.
            </p>
          </div>
        </div>

        {confirmState.error && <Notice tone="bad">{confirmState.error}</Notice>}

        <form action={confirmForm} className="flex flex-col gap-3">
          <CodeField
            label="Code from your app"
            hint="If it just ticked over, use the new one."
          />
          <div className="flex flex-wrap gap-2">
            <SubmitButton
              icon={<ShieldCheck size={15} />}
              pendingLabel="Checking..."
            >
              Turn on 2FA
            </SubmitButton>
          </div>
        </form>

        <form action={startForm}>
          <button
            type="submit"
            className="cursor-pointer text-xs font-semibold text-[var(--admin-muted)] underline underline-offset-2 hover:text-[var(--admin-text)]"
          >
            Start over with a new QR code
          </button>
        </form>
      </div>
    );
  }

  // status === "off"
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-[var(--admin-muted)]">
        Right now your password is the only thing between the internet and this
        admin panel. Rate limiting makes it impractical to <em>guess</em>, but
        it does nothing if the password itself leaks — reused somewhere that
        gets breached, phished, or caught on a screen share. A second factor is
        what covers that.
      </p>

      {startState.error && <Notice tone="bad">{startState.error}</Notice>}

      <form action={startForm}>
        <SubmitButton
          icon={<ShieldCheck size={15} />}
          pendingLabel="Generating..."
        >
          Set up two-factor authentication
        </SubmitButton>
      </form>

      <p className="flex items-start gap-2 text-xs text-[var(--admin-muted)]">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        <span>
          Lost your phone later? You can always switch 2FA off from the database
          — deleting the <code className="font-mono">AdminTotp</code> row
          disables it — so this can&apos;t lock you out permanently.
        </span>
      </p>
    </div>
  );
}
