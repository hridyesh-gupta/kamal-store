import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { tableNav, type SearchParams } from "@/lib/table-params";
import { PageHeader, StatCard } from "@/components/admin/ui";
import {
  getCustomersPage,
  customersSummary,
  CustomersTable,
  CUSTOMER_SORTS,
} from "@/components/admin/reports/customers-report";

export const metadata = { title: "Customers" };

export default async function AdminCustomers({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const nav = tableNav({
    basePath: "/admin/customers",
    searchParams: sp,
    sorts: CUSTOMER_SORTS,
    defaultSort: "joined",
  });
  const [{ rows, total }, summary] = await Promise.all([
    getCustomersPage(nav),
    customersSummary(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Customers"
        subtitle="Everyone who has checked out, with the details they gave at checkout and what they've bought."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Customers" value={summary.total.toLocaleString("en-IN")} />
        <StatCard
          label="Repeat buyers"
          value={summary.repeat.toLocaleString("en-IN")}
          sub="more than one order"
        />
        <StatCard
          label="On the mailing list"
          value={summary.subscribed.toLocaleString("en-IN")}
          sub="subscribed at checkout or from the store"
        />
        <StatCard
          label="Contact numbers"
          value={`${summary.withPhone} / ${summary.total}`}
          sub="phone captured"
        />
      </div>

      <CustomersTable rows={rows} total={total} nav={nav} />

      <div>
        <Link
          href="/admin/emails?tab=subscribers"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#c026a0] hover:underline"
        >
          Email your subscribers <ChevronRight size={15} />
        </Link>
      </div>
    </div>
  );
}
