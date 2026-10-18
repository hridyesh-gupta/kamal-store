import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { createScenario } from "@/app/actions/scenario-actions";
import { dashCurrency } from "@/lib/dashboard-currencies";
import { SubmitButton } from "@/components/admin/submit-button";

export const metadata = { title: "Dashboard" };

export default async function Dashboard2List() {
  const scenarios = await prisma.dashboardScenario.findMany({
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--admin-text)]">
          Dashboard
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--admin-muted)]">
          Editable, saved what-if dashboards. Type any figures, in any currency,
          to visualize how your dashboard would look, the view is a pixel-for-
          pixel twin of your real dashboard, with no edit controls on it.
        </p>
      </div>

      <form
        action={createScenario}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
      >
        <input
          name="name"
          placeholder="New scenario name (e.g. Launch month)"
          className="min-w-[220px] flex-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-sm text-[var(--admin-text)] placeholder:text-[var(--admin-muted)] outline-none focus:border-[#ff90e8]"
        />
        <SubmitButton pendingLabel="Creating…">Create scenario</SubmitButton>
      </form>

      {scenarios.length === 0 ? (
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-10 text-center text-sm text-[var(--admin-muted)]">
          No scenarios yet. Create one above to start visualizing.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {scenarios.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-[var(--admin-text)]">
                  {s.name}
                </div>
                <div className="text-xs text-[var(--admin-muted)]">
                  {dashCurrency(s.currency).symbol} {s.currency} · updated{" "}
                  {s.updatedAt.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </div>
              </div>
              <Link
                href={`/admin/dashboard2/${s.id}`}
                className="rounded-xl border border-[var(--admin-border)] px-4 py-2 text-sm font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
              >
                View
              </Link>
              <Link
                href={`/admin/dashboard2/${s.id}/edit`}
                className="rounded-xl bg-[#ff90e8] px-4 py-2 text-sm font-semibold text-black hover:bg-[#ff4dd8]"
              >
                Edit figures
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
