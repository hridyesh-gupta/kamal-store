import { tableNav, type SearchParams } from "@/lib/table-params";
import { AnalyticsHeader } from "@/components/admin/analytics/table";
import {
  getSalesPage,
  SalesTable,
  SALE_SORTS,
} from "@/components/admin/reports/sales-report";
import {
  StatusFilter,
  parseStatusParam,
  statusCopy,
} from "@/components/admin/reports/status-filter";

// Prefixed so it can't be mistaken for the Sales screen in a browser tab.
export const metadata = { title: "Analytics · Sales" };

export default async function SalesReport({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const status = parseStatusParam(
    typeof sp.status === "string" ? sp.status : undefined
  );
  const nav = tableNav({
    basePath: "/admin/analytics/sales",
    searchParams: sp,
    sorts: SALE_SORTS,
    defaultSort: "date",
  });
  const { rows, total } = await getSalesPage(status, nav);
  const copy = statusCopy(status);

  return (
    <div>
      <AnalyticsHeader
        title="Sales"
        subtitle={`${total.toLocaleString("en-IN")} ${copy.countLabel.toLowerCase()} - each with the product, customer, amount and time`}
      />
      <StatusFilter current={status} basePath="/admin/analytics/sales" />
      <div className="mt-4">
        <SalesTable
          rows={rows}
          total={total}
          nav={nav}
          showStatus={status === "all"}
          empty={copy.empty}
        />
      </div>
    </div>
  );
}
