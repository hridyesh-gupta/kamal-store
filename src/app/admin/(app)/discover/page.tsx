import Link from "next/link";
import { Eye, Users, Repeat, MousePointerClick } from "lucide-react";
import {
  getVisitorInsights,
  type NamedCount,
  type VisitorRange,
} from "@/lib/visitors";
import { storeUrl } from "@/lib/mail";
import { PageHeader, Panel, EmptyState, StatCard } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Discover" };

const RANGES: VisitorRange[] = [7, 30, 90];

function parseRange(raw: string | undefined): VisitorRange {
  const n = Number(raw);
  return RANGES.includes(n as VisitorRange) ? (n as VisitorRange) : 30;
}

/** A plain ranked list. Bars are relative to the top row, not to the total. */
function RankedList({
  rows,
  empty,
}: {
  rows: NamedCount[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-[var(--admin-muted)]">{empty}</p>;
  }
  const top = rows[0].count || 1;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-[var(--admin-text)]">{r.name}</span>
            <span className="flex-shrink-0 font-semibold text-[var(--admin-text)]">
              {r.count.toLocaleString("en-IN")}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--admin-hover)]">
            <div
              className="h-full rounded-full bg-[#ff90e8]"
              style={{ width: `${Math.max(4, (r.count / top) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminDiscover({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { days: raw } = await searchParams;
  const days = parseRange(raw);

  let ownHost = "";
  try {
    ownHost = new URL(storeUrl()).hostname.replace(/^www\./, "");
  } catch {
    ownHost = "";
  }
  const data = await getVisitorInsights(days, ownHost);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Discover"
        subtitle="The people who visit your store without ever telling you who they are. Most of your traffic is these people, and until they type an email at checkout they appear nowhere else in the admin."
      />

      <nav
        aria-label="Time range"
        className="flex flex-wrap gap-2 border-b border-[var(--admin-border)] pb-3"
      >
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/admin/discover?days=${r}`}
            scroll={false}
            aria-current={r === days ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
              r === days
                ? "bg-[var(--admin-text)] text-[var(--admin-panel)]"
                : "text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]"
            )}
          >
            Last {r} days
          </Link>
        ))}
      </nav>

      {data.empty ? (
        <EmptyState>
          Nothing recorded in the last {days} days. Visits are counted by a small
          script that runs in the visitor&apos;s browser, so this stays empty
          until real people (not crawlers) open your store.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Visitors"
              value={data.visitors.toLocaleString("en-IN")}
              sub="separate browsers"
            />
            <StatCard
              label="Page views"
              value={data.views.toLocaleString("en-IN")}
              sub={`${data.viewsPerVisitor} per visitor`}
            />
            <StatCard
              label="Came back"
              value={data.returning.toLocaleString("en-IN")}
              sub="visited more than once"
            />
            <StatCard
              label="Became known"
              value={
                data.funnel.find((f) => f.label === "Entered their details")
                  ?.count.toLocaleString("en-IN") ?? "0"
              }
              sub="gave you an email address"
            />
          </div>

          <Panel
            title="How far people get"
            desc="Each step as a share of the one above it. The biggest drop is where your money is leaking, and it is almost never the last step."
          >
            <ol className="flex flex-col gap-3">
              {data.funnel.map((step, i) => (
                <li key={step.label} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[var(--admin-hover)] text-xs font-bold text-[var(--admin-text)]">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-[var(--admin-text)]">
                        {step.label}
                      </span>
                      <span className="text-sm text-[var(--admin-text)]">
                        <b>{step.count.toLocaleString("en-IN")}</b>
                        {step.ofPrevious !== null && (
                          <span className="text-[var(--admin-muted)]">
                            {" "}
                            · {step.ofPrevious}% of the step above
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-[var(--admin-muted)]">
                      {step.help}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel
              title="Most looked-at products"
              desc="Views, not sales. A product high here and low in Sales is priced or described wrong, not undiscovered."
            >
              <RankedList
                rows={data.topProducts}
                empty="No product pages viewed yet."
              />
            </Panel>

            <Panel
              title="Where they came from"
              desc="The site they clicked through from. Direct means they typed the address, used a bookmark, or arrived from somewhere that hides the referrer, which includes most apps and email clients."
            >
              <RankedList rows={data.referrers} empty="No referrers recorded." />
            </Panel>

            <Panel
              title="Countries"
              desc="From the network, not from anything they typed. Blank means your host did not report one."
            >
              <RankedList rows={data.countries} empty="No countries recorded." />
            </Panel>

            <Panel
              title="Phone or computer"
              desc="Worth knowing before you spend a weekend on a layout most of your buyers will never see."
            >
              <RankedList rows={data.devices} empty="No devices recorded." />
            </Panel>
          </div>
        </>
      )}

      <Panel
        title="What is not here, and why"
        desc="So you know the edges of what these numbers can tell you."
      >
        <ul className="flex flex-col gap-3 text-sm text-[var(--admin-muted)]">
          <li className="flex gap-2">
            <Users size={16} className="mt-0.5 flex-shrink-0" />
            <span>
              <b className="text-[var(--admin-text)]">
                No names, emails or phone numbers.
              </b>{" "}
              An anonymous visitor has not given you any, and there is no honest
              way to find them. The moment somebody types an email at checkout
              they stop being anonymous and show up under Sales, including when
              they abandon.
            </span>
          </li>
          <li className="flex gap-2">
            <Eye size={16} className="mt-0.5 flex-shrink-0" />
            <span>
              <b className="text-[var(--admin-text)]">
                A visitor is a browser, not a person.
              </b>{" "}
              Somebody on their phone and then their laptop counts twice, and
              clearing their browser data makes them new again.
            </span>
          </li>
          <li className="flex gap-2">
            <MousePointerClick size={16} className="mt-0.5 flex-shrink-0" />
            <span>
              <b className="text-[var(--admin-text)]">
                Counted in the browser, not on the server.
              </b>{" "}
              Anything that does not run JavaScript never appears, which quietly
              removes most crawlers and bots. These numbers are smaller than a
              raw server log and much closer to real people.
            </span>
          </li>
          <li className="flex gap-2">
            <Repeat size={16} className="mt-0.5 flex-shrink-0" />
            <span>
              <b className="text-[var(--admin-text)]">
                The funnel mixes two kinds of counting.
              </b>{" "}
              The first three steps count browsers; the last two count orders. A
              person who buys twice is one visitor and two orders, so the last
              step can read higher than it feels.
            </span>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
