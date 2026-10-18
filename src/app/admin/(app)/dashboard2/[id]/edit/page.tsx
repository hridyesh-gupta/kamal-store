import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SectionLayout } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { StickySave } from "@/components/admin/sticky-save";
import { updateScenario, deleteScenario } from "@/app/actions/scenario-actions";
import { DASH_CURRENCIES } from "@/lib/dashboard-currencies";
import type { ScenarioPayload } from "@/lib/scenario";
import { ScenarioListsEditor } from "@/components/admin/dashboard/scenario-lists-editor";

const inputCls =
  "w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-sm text-[var(--admin-text)] outline-none focus:border-[#ff90e8]";

const NAV = [
  { id: "scenario", label: "Scenario" },
  { id: "stats", label: "Stat cards" },
  { id: "overview", label: "Your overview" },
  { id: "chart", label: "Sales over time" },
  { id: "top-products", label: "Top products" },
  { id: "recent-activity", label: "Recent activity" },
  { id: "danger", label: "Delete" },
];

function Panel({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5"
    >
      <h2 className="mb-4 text-base font-bold text-[var(--admin-text)]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Num({
  label,
  name,
  defaultValue,
  step = "1",
}: {
  label: string;
  name: string;
  defaultValue: number;
  step?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[var(--admin-muted)]">
        {label}
      </span>
      <input
        type="number"
        step={step}
        name={name}
        defaultValue={defaultValue}
        className={inputCls}
      />
    </label>
  );
}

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
  return {
    title: scenario ? `Dashboard · Editing ${scenario.name}` : "Dashboard",
  };
}

export default async function Dashboard2Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [scenario, products] = await Promise.all([
    prisma.dashboardScenario.findUnique({ where: { id } }),
    prisma.product.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, coverImageUrl: true },
    }),
  ]);
  if (!scenario) notFound();
  const p = scenario.data as unknown as ScenarioPayload;

  const chartText = p.chart.join(", ");
  const productOptions = products.map((pr) => ({
    id: pr.id,
    name: pr.name,
    image: pr.coverImageUrl || "",
  }));
  const initialTop = p.topProducts.map((t) => ({
    name: t.name,
    sales: t.sales,
    revenue: t.revenue,
    image: t.image ?? "",
  }));
  const initialActivity = p.recentActivity.map((a) => ({
    title: a.title,
    subtitle: a.subtitle,
    timeAgo: a.timeAgo,
  }));

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/dashboard2"
          className="text-sm font-medium text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
        >
          ← Scenarios
        </Link>
        <Link
          href={`/admin/dashboard2/${id}`}
          className="rounded-xl border border-[var(--admin-border)] px-4 py-2 text-sm font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
        >
          View dashboard →
        </Link>
      </div>

      <SectionLayout nav={<SectionNav items={NAV} />}>
        <div className="flex flex-col gap-5">
          <form action={updateScenario.bind(null, id)} className="flex flex-col gap-5">
            <Panel id="scenario" title="Scenario">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block sm:col-span-1">
                  <span className="mb-1 block text-xs font-semibold text-[var(--admin-muted)]">
                    Name
                  </span>
                  <input name="name" defaultValue={scenario.name} className={inputCls} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-[var(--admin-muted)]">
                    Currency
                  </span>
                  <select
                    name="currency"
                    defaultValue={p.currency}
                    className={`${inputCls} cursor-pointer`}
                  >
                    {DASH_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.symbol} {c.label} ({c.code})
                      </option>
                    ))}
                  </select>
                </label>
                <Num label="Range (days)" name="rangeDays" defaultValue={p.rangeDays} />
              </div>
            </Panel>

            <Panel id="stats" title="Stat cards (value + previous period)">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Num label="Sales" name="salesValue" defaultValue={p.sales.value} />
                <Num label="Sales - previous" name="salesPrev" defaultValue={p.sales.prev} />
                <Num label="Revenue" name="revenueValue" defaultValue={p.revenue.value} step="0.01" />
                <Num label="Revenue - previous" name="revenuePrev" defaultValue={p.revenue.prev} step="0.01" />
                <Num label="Customers" name="customersValue" defaultValue={p.customers.value} />
                <Num label="Customers - previous" name="customersPrev" defaultValue={p.customers.prev} />
                <Num label="Conversion %" name="conversionValue" defaultValue={p.conversion.value} step="0.1" />
                <Num label="Conversion % - previous" name="conversionPrev" defaultValue={p.conversion.prev} step="0.1" />
              </div>
            </Panel>

            <Panel id="overview" title="Your overview">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <Num label="Total sales" name="ovTotalSales" defaultValue={p.overview.totalSales} />
                <Num label="Total revenue" name="ovTotalRevenue" defaultValue={p.overview.totalRevenue} step="0.01" />
                <Num label="Customers" name="ovCustomers" defaultValue={p.overview.customers} />
                <Num label="Products" name="ovProducts" defaultValue={p.overview.products} />
                <Num label="Files downloaded" name="ovFilesDownloaded" defaultValue={p.overview.filesDownloaded} />
              </div>
            </Panel>

            <Panel id="chart" title="Sales over time">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[var(--admin-muted)]">
                  Chart values, comma-separated, in the selected currency (each is
                  one point on the graph)
                </span>
                <textarea name="chart" rows={3} defaultValue={chartText} className={inputCls} />
              </label>
            </Panel>

            <ScenarioListsEditor
              products={productOptions}
              initialTop={initialTop}
              initialActivity={initialActivity}
            />

            <StickySave label="Save & view" pendingLabel="Saving…" />
          </form>

          <form
            action={deleteScenario.bind(null, id)}
            id="danger"
            className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
          >
            <ConfirmButton
              message={`Delete scenario "${scenario.name}"? This cannot be undone.`}
              pendingLabel="Deleting…"
              className="cursor-pointer rounded-xl border border-[#dc341e] px-4 py-2 text-sm font-semibold text-[#dc341e] hover:bg-[#dc341e]/10"
            >
              Delete scenario
            </ConfirmButton>
          </form>
        </div>
      </SectionLayout>
    </div>
  );
}
