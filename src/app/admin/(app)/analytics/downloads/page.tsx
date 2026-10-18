import { prisma } from "@/lib/prisma";
import { fmtDateTime } from "@/lib/admin-format";
import {
  tableNav,
  type SearchParams,
  type SortDir,
  type SortSpec,
} from "@/lib/table-params";
import { Badge } from "@/components/ui/badge";
import {
  AnalyticsHeader,
  Table,
  Th,
  Td,
  Empty,
  Pager,
} from "@/components/admin/analytics/table";

export const metadata = { title: "Analytics · Downloads" };

const EVENT_SORTS: SortSpec = {
  when: "desc",
  product: "asc",
  customer: "asc",
  file: "asc",
  type: "asc",
};

const TOKEN_SORTS: SortSpec = {
  granted: "desc",
  product: "asc",
  customer: "asc",
  downloads: "desc",
};

function eventOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "product":
      return [{ token: { order: { product: { name: dir } } } }];
    case "customer":
      return [{ token: { order: { buyer: { email: dir } } } }];
    case "file":
      return [{ fileName: dir }];
    case "type":
      return [{ kind: dir }];
    default:
      return [{ createdAt: dir }];
  }
}

function tokenOrderBy(sort: string, dir: SortDir) {
  switch (sort) {
    case "product":
      return [{ order: { product: { name: dir } } }];
    case "customer":
      return [{ order: { buyer: { email: dir } } }];
    case "downloads":
      return [{ downloadCount: dir }];
    default:
      return [{ createdAt: dir }];
  }
}

export default async function DownloadsReport({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  // Two tables on one screen, so each carries its own page and sort.
  const eventNav = tableNav({
    basePath: "/admin/analytics/downloads",
    searchParams: sp,
    sorts: EVENT_SORTS,
    defaultSort: "when",
    prefix: "e",
  });
  const tokenNav = tableNav({
    basePath: "/admin/analytics/downloads",
    searchParams: sp,
    sorts: TOKEN_SORTS,
    defaultSort: "granted",
    prefix: "t",
  });

  const [events, eventCount, opens, tokens, tokenCount, counted] =
    await Promise.all([
      prisma.downloadEvent.findMany({
        orderBy: eventOrderBy(eventNav.params.sort, eventNav.params.dir),
        skip: eventNav.params.skip,
        take: eventNav.params.take,
        select: {
          id: true,
          fileName: true,
          kind: true,
          createdAt: true,
          token: {
            select: {
              order: {
                select: {
                  buyer: { select: { email: true } },
                  product: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.downloadEvent.count(),
      prisma.downloadEvent.count({ where: { kind: "link" } }),
      prisma.downloadToken.findMany({
        orderBy: tokenOrderBy(tokenNav.params.sort, tokenNav.params.dir),
        skip: tokenNav.params.skip,
        take: tokenNav.params.take,
        select: {
          id: true,
          downloadCount: true,
          maxDownloads: true,
          expiresAt: true,
          createdAt: true,
          order: {
            select: {
              buyer: { select: { email: true } },
              product: { select: { name: true, files: { select: { name: true } } } },
            },
          },
        },
      }),
      prisma.downloadToken.count(),
      // downloadCount is the all-time total; per-event rows only exist from the
      // day logging was added, so the two can legitimately disagree.
      prisma.downloadToken.aggregate({ _sum: { downloadCount: true } }),
    ]);

  const totalDownloads = counted._sum.downloadCount ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <AnalyticsHeader
        title="Downloads"
        subtitle={`${totalDownloads} total download${totalDownloads === 1 ? "" : "s"
          } - every file fetched and link opened, by whom and when`}
      />

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--admin-text)]">
            Download activity
          </h2>
          <p className="text-sm text-[var(--admin-muted)]">
            {eventCount === 0
              ? "Logged from the moment a buyer opens their access link"
              : `${eventCount} logged · ${opens} external link${opens === 1 ? "" : "s"
              } opened`}
          </p>
        </div>
        {eventCount === 0 ? (
          <Empty>
            Nothing downloaded yet. Every file download and external link a
            buyer opens is recorded here with the exact time.
          </Empty>
        ) : (
          <div>
            <Table>
              <thead>
                <tr>
                  <Th nav={eventNav} col="when">
                    When
                  </Th>
                  <Th nav={eventNav} col="product">
                    Product
                  </Th>
                  <Th nav={eventNav} col="customer">
                    Customer
                  </Th>
                  <Th nav={eventNav} col="file">
                    File
                  </Th>
                  <Th nav={eventNav} col="type">
                    Type
                  </Th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                      {fmtDateTime(e.createdAt)}
                    </Td>
                    <Td>{e.token?.order?.product?.name ?? "-"}</Td>
                    <Td>{e.token?.order?.buyer?.email ?? "-"}</Td>
                    <Td>{e.fileName || "-"}</Td>
                    <Td className="whitespace-nowrap">
                      {e.kind === "link" ? (
                        <Badge color="purple">Link opened</Badge>
                      ) : (
                        <Badge color="white">File</Badge>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pager nav={eventNav} total={eventCount} noun="events" />
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-base font-bold text-[var(--admin-text)]">
          Access links
        </h2>
        {tokenCount === 0 ? (
          <Empty>No purchases yet, so no access links have been issued.</Empty>
        ) : (
          <div>
            <Table>
              <thead>
                <tr>
                  <Th nav={tokenNav} col="granted">
                    Access granted
                  </Th>
                  <Th nav={tokenNav} col="product">
                    Product
                  </Th>
                  <Th nav={tokenNav} col="customer">
                    Customer
                  </Th>
                  <Th>Files</Th>
                  <Th right nav={tokenNav} col="downloads">
                    Downloads
                  </Th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => {
                  const files = t.order?.product?.files ?? [];
                  return (
                    <tr key={t.id}>
                      <Td className="whitespace-nowrap text-[var(--admin-muted)]">
                        {fmtDateTime(t.createdAt)}
                      </Td>
                      <Td>{t.order?.product?.name ?? "-"}</Td>
                      <Td>{t.order?.buyer?.email ?? "-"}</Td>
                      <Td className="text-[var(--admin-muted)]">
                        {files.length ? files.map((f) => f.name).join(", ") : "-"}
                      </Td>
                      <Td right className="whitespace-nowrap">
                        {t.downloadCount}
                        {t.maxDownloads ? ` / ${t.maxDownloads}` : ""}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pager nav={tokenNav} total={tokenCount} noun="access links" />
          </div>
        )}
      </section>
    </div>
  );
}
