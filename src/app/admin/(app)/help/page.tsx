import Link from "next/link";
import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import {
  runStoreHealth,
  summarise,
  type Check,
  type CheckStatus,
} from "@/lib/store-health";
import { PageHeader, FormSection, SectionLayout } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { ReconcilePanel } from "@/components/admin/help/reconcile-panel";
import { reportFromParams } from "@/lib/reconcile";
import { isRazorpayConfigured } from "@/lib/razorpay";

export const metadata = { title: "Help" };

const STYLES: Record<
  CheckStatus,
  { icon: React.ComponentType<{ size?: number }>; color: string; label: string }
> = {
  fail: { icon: CircleX, color: "#dc341e", label: "Needs fixing" },
  warn: { icon: TriangleAlert, color: "#8a6d00", label: "Worth a look" },
  ok: { icon: CircleCheck, color: "#1f9d55", label: "Fine" },
  info: { icon: Info, color: "var(--admin-muted)", label: "For information" },
};

function CheckRow({ check }: { check: Check }) {
  const style = STYLES[check.status];
  const Icon = style.icon;
  return (
    <li className="flex gap-3 border-t border-[var(--admin-border)] py-3 first:border-t-0 first:pt-0">
      <span className="mt-0.5 flex-shrink-0" style={{ color: style.color }}>
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--admin-text)]">
          {check.label}
        </p>
        <p className="mt-0.5 text-sm text-[var(--admin-muted)]">{check.detail}</p>
        {check.fix && (
          <p className="mt-1 text-sm text-[var(--admin-text)]">{check.fix}</p>
        )}
        {check.href && (
          <Link
            href={check.href}
            className="mt-1.5 inline-block text-sm font-semibold text-[#c026a0] hover:underline"
          >
            {check.hrefLabel ?? "Open"} →
          </Link>
        )}
      </div>
    </li>
  );
}

function Tally({
  status,
  count,
}: {
  status: CheckStatus;
  count: number;
}) {
  const style = STYLES[status];
  const Icon = style.icon;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4">
      <span style={{ color: style.color }}>
        <Icon size={20} />
      </span>
      <div>
        <div className="text-xl font-bold text-[var(--admin-text)]">{count}</div>
        <div className="text-xs text-[var(--admin-muted)]">{style.label}</div>
      </div>
    </div>
  );
}

type HelpParams = {
  reconciled?: string;
  checked?: string;
  rescued?: string;
  failed?: string;
  refunded?: string;
  abandoned?: string;
  unknown?: string;
  skipped?: string;
};

export default async function AdminHelp({
  searchParams,
}: {
  searchParams: Promise<HelpParams>;
}) {
  const params = await searchParams;
  // Only show a result when we actually came back from a run, so a reload with
  // a stale URL doesn't claim "checked 0 orders" out of nowhere.
  const report =
    params.reconciled === "1" ? reportFromParams(params) : undefined;
  const groups = await runStoreHealth();
  const totals = summarise(groups);
  const nav = groups.map((g) => ({ id: g.id, label: g.title }));

  const headline =
    totals.fail > 0
      ? "Something here is costing you sales or deliveries right now."
      : totals.warn > 0
        ? "Nothing is broken, but a few foreseeable cases aren't covered."
        : "Everything checked out.";

  return (
    <div>
      <PageHeader
        title="Store health"
        subtitle="The things that fail quietly: keys that aren't set, a sending domain that was never verified, a live product with nothing to download. Checked fresh every time you open this page."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tally status="fail" count={totals.fail} />
        <Tally status="warn" count={totals.warn} />
        <Tally status="ok" count={totals.ok} />
        <Tally status="info" count={totals.info} />
      </div>
      <p className="mb-6 text-sm text-[var(--admin-muted)]">{headline}</p>

      <SectionLayout nav={<SectionNav items={nav} />}>
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <FormSection
              key={group.id}
              id={group.id}
              title={group.title}
              desc={group.desc}
            >
              <ul className="flex flex-col">
                {group.checks.map((check) => (
                  <CheckRow key={check.label} check={check} />
                ))}
              </ul>
              {group.id === "payments" && (
                <ReconcilePanel
                  report={report}
                  configured={isRazorpayConfigured()}
                />
              )}
            </FormSection>
          ))}
        </div>
      </SectionLayout>
    </div>
  );
}
