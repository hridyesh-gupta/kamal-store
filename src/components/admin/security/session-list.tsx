"use client";

import { useActionState } from "react";
import { LogOut, MonitorSmartphone } from "lucide-react";
import {
  revokeOtherSessionsAction,
  revokeSessionAction,
  type SecurityState,
} from "@/app/actions/security-actions";
import { SubmitButton } from "@/components/admin/submit-button";
import { Notice } from "@/components/admin/emails/notice";

export type SessionRow = {
  id: string;
  device: string;
  ip: string;
  signedInLabel: string;
  lastSeenLabel: string;
  isCurrent: boolean;
  revoked: boolean;
};

export function SessionList({ sessions }: { sessions: SessionRow[] }) {
  const [revokeState, revokeForm] = useActionState<SecurityState, FormData>(
    revokeSessionAction,
    {}
  );
  const [othersState, othersForm] = useActionState<SecurityState, FormData>(
    revokeOtherSessionsAction,
    {}
  );

  const others = sessions.filter((s) => !s.isCurrent && !s.revoked).length;

  return (
    <div className="flex flex-col gap-4">
      {revokeState.error && <Notice tone="bad">{revokeState.error}</Notice>}
      {revokeState.ok && <Notice tone="ok">{revokeState.ok}</Notice>}
      {othersState.error && <Notice tone="bad">{othersState.error}</Notice>}
      {othersState.ok && <Notice tone="ok">{othersState.ok}</Notice>}

      <ul className="flex flex-col gap-2">
        {sessions.map((s) => (
          <li
            key={s.id}
            className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 ${
              s.revoked
                ? "border-[var(--admin-border)] opacity-55"
                : s.isCurrent
                  ? "border-[#ff90e8]"
                  : "border-[var(--admin-border)]"
            }`}
          >
            <MonitorSmartphone
              size={18}
              className="shrink-0 text-[var(--admin-muted)]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--admin-text)]">
                  {s.device}
                </span>
                {s.isCurrent && !s.revoked && (
                  <span className="rounded-full bg-[#ff90e8] px-2 py-0.5 text-xs font-bold text-black">
                    This device
                  </span>
                )}
                {s.revoked && (
                  <span className="rounded-full bg-[var(--admin-hover)] px-2 py-0.5 text-xs font-semibold text-[var(--admin-muted)]">
                    Signed out
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-[var(--admin-muted)]">
                <span className="font-mono">{s.ip || "unknown IP"}</span> · last
                active {s.lastSeenLabel} · signed in {s.signedInLabel}
              </div>
            </div>

            {!s.revoked && (
              <form action={revokeForm}>
                <input type="hidden" name="id" value={s.id} />
                <SubmitButton
                  variant="outline"
                  size="sm"
                  icon={<LogOut size={14} />}
                  pendingLabel="Signing out..."
                >
                  {s.isCurrent ? "Sign out here" : "Sign out"}
                </SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>

      {others > 0 && (
        <form action={othersForm}>
          <SubmitButton
            variant="danger"
            size="sm"
            icon={<LogOut size={14} />}
            pendingLabel="Signing out..."
          >
            Sign out all {others} other device{others === 1 ? "" : "s"}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
