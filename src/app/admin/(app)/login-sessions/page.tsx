import { CircleCheck, CircleX } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { currentSession } from "@/lib/auth";
import {
  getTotpState,
  listLoginsPage,
  listSessions,
  loginCounts,
  pruneSessions,
} from "@/lib/admin-security";
import { tableNav, type SearchParams } from "@/lib/table-params";
import { Pager } from "@/components/admin/analytics/table";
import {
  SessionList,
  type SessionRow,
} from "@/components/admin/security/session-list";
import { formatSecretForDisplay } from "@/lib/totp";
import { fmtAge, fmtDate, fmtDateTime, fmtUserAgent } from "@/lib/admin-format";
import { PageHeader, SectionLayout, FormSection } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { QrCode } from "@/components/admin/qr-code";
import {
  TotpSetup,
  type TotpView,
} from "@/components/admin/security/totp-setup";

export const metadata = { title: "Login sessions" };

/** Plain-English name for how far an attempt got. */
const STAGE_LABEL: Record<string, string> = {
  password: "Password",
  "password+totp": "Password + 2FA code",
  totp: "2FA code",
  "rate-limited": "Blocked by rate limit",
};

export default async function LoginSessionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  // The sign-in log is the only long list here; sessions are a handful.
  const loginNav = tableNav({
    basePath: "/admin/login-sessions",
    searchParams: sp,
    sorts: { when: "desc" },
    defaultSort: "when",
    prefix: "l",
  });
  const settings = await getSettings();
  const issuer = settings.storeName || "Creator Store";

  await pruneSessions();

  const [loginPage, counts, totp, sessions, here] = await Promise.all([
    listLoginsPage(loginNav.params.skip, loginNav.params.take),
    loginCounts(),
    getTotpState(issuer),
    listSessions(),
    currentSession(),
  ]);

  const { rows: logins, total: loginTotal } = loginPage;

  const sessionRows: SessionRow[] = sessions.map((s) => ({
    id: s.id,
    device: fmtUserAgent(s.userAgent),
    ip: s.ip,
    signedInLabel: fmtAge(s.createdAt),
    lastSeenLabel: fmtAge(s.lastSeenAt),
    isCurrent: s.id === here?.id,
    revoked: s.revokedAt !== null,
  }));

  const view: TotpView =
    totp.status === "pending"
      ? {
          status: "pending",
          secretDisplay: formatSecretForDisplay(totp.secret),
          secretRaw: totp.secret,
        }
      : totp.status === "on"
        ? { status: "on", confirmedLabel: fmtDate(totp.confirmedAt) }
        : totp.status === "unreadable"
          ? { status: "unreadable" }
          : { status: "off" };

  const nav = [
    { id: "devices", label: "Signed-in devices" },
    { id: "history", label: "Sign-in history" },
    {
      id: "two-factor",
      label: totp.status === "on" ? "Two-factor (on)" : "Set up 2FA",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Login sessions"
        subtitle="Every attempt to sign in to this admin panel, and the second factor that protects it."
      />

      <SectionLayout nav={<SectionNav items={nav} />}>
        <div className="flex flex-col gap-5">
          <FormSection
            id="devices"
            title="Signed-in devices"
            desc="Every browser currently holding a login. Signing one out takes effect immediately, even if someone still has the cookie. Changing your admin password signs all of them out at once."
          >
            {sessionRows.length === 0 ? (
              <p className="text-sm text-[var(--admin-muted)]">
                No active sessions are recorded. This is expected right after a
                password change, which signs every device out.
              </p>
            ) : (
              <SessionList sessions={sessionRows} />
            )}
          </FormSection>

          <FormSection
            id="history"
            title="Sign-in history"
            desc={
              counts.total === 0
                ? "Nothing recorded yet. Every sign-in from now on shows up here."
                : `${counts.total} attempt${counts.total === 1 ? "" : "s"} since ${fmtDate(counts.since)}${
                    counts.failed > 0
                      ? `, ${counts.failed} of them failed.`
                      : ", all of them successful."
                  }`
            }
          >
            {logins.length === 0 ? (
              <p className="text-sm text-[var(--admin-muted)]">
                No sign-ins recorded yet. Log out and back in to see one appear.
              </p>
            ) : (
              <>
                {counts.failed > 0 && (
                  <p className="text-sm text-[var(--admin-muted)]">
                    A few failures are normal — a mistyped password looks
                    exactly like this. What&apos;s worth a second look is a run
                    of them from an IP you don&apos;t recognise.
                  </p>
                )}
                <div className="-mx-1 overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--admin-border)] text-left">
                        <th className="px-1 pb-2 font-semibold text-[var(--admin-muted)]">
                          When
                        </th>
                        <th className="px-1 pb-2 font-semibold text-[var(--admin-muted)]">
                          Result
                        </th>
                        <th className="px-1 pb-2 font-semibold text-[var(--admin-muted)]">
                          Step
                        </th>
                        <th className="px-1 pb-2 font-semibold text-[var(--admin-muted)]">
                          IP address
                        </th>
                        <th className="px-1 pb-2 font-semibold text-[var(--admin-muted)]">
                          Device
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {logins.map((l) => (
                        <tr
                          key={l.id}
                          className="border-b border-[var(--admin-border)] last:border-0"
                        >
                          <td className="whitespace-nowrap px-1 py-2.5">
                            <div className="font-medium text-[var(--admin-text)]">
                              {fmtAge(l.createdAt)}
                            </div>
                            <div className="text-xs text-[var(--admin-muted)]">
                              {fmtDateTime(l.createdAt)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-1 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold ${
                                l.success ? "text-[#1f9d55]" : "text-[#dc341e]"
                              }`}
                            >
                              {l.success ? (
                                <CircleCheck size={14} />
                              ) : (
                                <CircleX size={14} />
                              )}
                              {l.success ? "Signed in" : "Failed"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-1 py-2.5 text-[var(--admin-muted)]">
                            {STAGE_LABEL[l.stage] ?? l.stage}
                          </td>
                          <td className="whitespace-nowrap px-1 py-2.5 font-mono text-xs text-[var(--admin-muted)]">
                            {l.ip || "unknown"}
                          </td>
                          <td className="px-1 py-2.5 text-[var(--admin-muted)]">
                            {fmtUserAgent(l.userAgent)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager nav={loginNav} total={loginTotal} noun="attempts" />
                <p className="text-xs text-[var(--admin-muted)]">
                  IP addresses come from the proxy header, so they identify a
                  network rather than a person.
                </p>
              </>
            )}
          </FormSection>

          <FormSection
            id="two-factor"
            title="Two-factor authentication"
            desc="A 6-digit code from your phone, asked for after your password."
          >
            <TotpSetup
              view={view}
              qr={
                totp.status === "pending" ? (
                  <QrCode value={totp.uri} label="Scan to add this store to your authenticator app" />
                ) : undefined
              }
            />
          </FormSection>
        </div>
      </SectionLayout>
    </div>
  );
}
