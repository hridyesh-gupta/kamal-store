import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { DashboardView } from "@/components/admin/dashboard/dashboard-view";
import { scenarioToDashboardData, type ScenarioPayload } from "@/lib/scenario";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const scenario = await prisma.dashboardScenario.findUnique({
    where: { id },
    select: { name: true },
  });
  return { title: scenario ? `Dashboard · ${scenario.name}` : "Dashboard" };
}

export default async function Dashboard2View({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [scenario, settings] = await Promise.all([
    prisma.dashboardScenario.findUnique({ where: { id } }),
    getSettings(),
  ]);
  if (!scenario) notFound();

  const payload = scenario.data as unknown as ScenarioPayload;
  const data = scenarioToDashboardData(payload);

  // A pristine twin of the live dashboard: no back link, no scenario name, no
  // edit button. Anything extra up here is the tell that gives the screenshot
  // away — and the sidebar already says which of the two you are looking at,
  // so there is nothing to be confused about. Figures are edited from the
  // scenario list instead.
  const rangePill = (
    <span className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-2 text-sm font-medium text-[var(--admin-text)]">
      Last {payload.rangeDays} days
    </span>
  );

  return (
    <div className="flex flex-col gap-5">
      <DashboardView
        data={data}
        greeting={settings.dashboardGreeting}
        subtitle={settings.dashboardSubtitle}
        headerRight={rangePill}
      />
    </div>
  );
}
