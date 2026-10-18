import { tableNav, type SearchParams } from "@/lib/table-params";
import { AnalyticsHeader } from "@/components/admin/analytics/table";
import {
  getCustomersPage,
  CustomersTable,
  CUSTOMER_SORTS,
} from "@/components/admin/reports/customers-report";

// Prefixed so it can't be mistaken for the Customers screen in a browser tab.
export const metadata = { title: "Analytics · Customers" };

export default async function CustomersReport({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const nav = tableNav({
    basePath: "/admin/analytics/customers",
    searchParams: sp,
    sorts: CUSTOMER_SORTS,
    defaultSort: "joined",
  });
  const { rows, total } = await getCustomersPage(nav);

  return (
    <div>
      <AnalyticsHeader
        title="Customers"
        subtitle={`${total.toLocaleString("en-IN")} customer${total === 1 ? "" : "s"
          } - details captured at checkout, with when they joined`}
      />
      <CustomersTable rows={rows} total={total} nav={nav} />
    </div>
  );
}
