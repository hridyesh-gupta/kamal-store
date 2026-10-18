import { computeRealDashboard } from "@/lib/dashboard-data";
import { RANGE_OPTIONS } from "@/lib/dashboard-types";
import { getSettings } from "@/lib/settings";
import { DashboardView } from "@/components/admin/dashboard/dashboard-view";
import { RangeSelect } from "@/components/admin/dashboard/range-select";

// Named after the sidebar entry, so a browser tab says which screen it is.
export const metadata = { title: "Home" };

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range } = await searchParams;
  const rangeDays = RANGE_OPTIONS.some((o) => o.days === Number(range))
    ? Number(range)
    : 30;

  const [data, settings] = await Promise.all([
    computeRealDashboard(rangeDays),
    getSettings(),
  ]);

  return (
    <DashboardView
      data={data}
      greeting={settings.dashboardGreeting}
      subtitle={settings.dashboardSubtitle}
      headerRight={<RangeSelect value={rangeDays} />}
      overviewHref="/admin/analytics"
      overviewLinks
    />
  );
}
