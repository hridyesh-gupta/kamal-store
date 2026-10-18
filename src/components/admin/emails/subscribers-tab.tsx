import { fmtDate } from "@/lib/admin-format";
import type { TableNav } from "@/lib/table-params";
import { EmptyState } from "@/components/admin/ui";
import { Pager } from "@/components/admin/analytics/table";
import { Badge } from "@/components/ui/badge";

export type SubscriberRow = {
  id: string;
  email: string;
  unsubscribedAt: Date | null;
  createdAt: Date;
};

export type OptedOutBuyer = { id: string; email: string };

/**
 * Two separate lists on purpose. Somebody on the mailing list and somebody who
 * bought once are different people with different permissions, and merging them
 * into one list is how a store ends up emailing the wrong group.
 *
 * Each list is read a page at a time, so the tab costs the same whether the
 * mailing list holds fifty addresses or fifty thousand.
 */
export function SubscribersTab({
  subscribers,
  subscriberTotal,
  subscriberNav,
  optedOutBuyers,
  optedOutTotal,
  optOutNav,
}: {
  subscribers: SubscriberRow[];
  subscriberTotal: number;
  subscriberNav: TableNav;
  optedOutBuyers: OptedOutBuyer[];
  optedOutTotal: number;
  optOutNav: TableNav;
}) {
  const rowCls =
    "flex items-center justify-between gap-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-4 py-2.5 text-sm";

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="mb-1 text-base font-bold text-[var(--admin-text)]">
          Mailing list
        </h2>
        <p className="mb-3 text-sm text-[var(--admin-muted)]">
          People who subscribed from the store header. These are who product
          announcements go to.
        </p>
        {subscriberTotal === 0 ? (
          <EmptyState>
            No subscribers yet. They appear here when people subscribe from the
            store header.
          </EmptyState>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {subscribers.map((s) => (
                <div key={s.id} className={rowCls}>
                  <span className="truncate font-medium text-[var(--admin-text)]">
                    {s.email}
                  </span>
                  <span className="flex-shrink-0 text-xs text-[var(--admin-muted)]">
                    {s.unsubscribedAt ? (
                      <span className="font-semibold text-[#dc341e]">
                        unsubscribed
                      </span>
                    ) : (
                      <>subscribed {fmtDate(s.createdAt)}</>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <Pager
              nav={subscriberNav}
              total={subscriberTotal}
              noun="subscribers"
            />
          </>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-base font-bold text-[var(--admin-text)]">
          Buyers who opted out
        </h2>
        <p className="mb-3 text-sm text-[var(--admin-muted)]">
          They asked not to be chased about unfinished purchases. They are
          skipped automatically and still receive receipts and download links,
          which are not marketing.
        </p>
        {optedOutTotal === 0 ? (
          <EmptyState>Nobody has opted out.</EmptyState>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {optedOutBuyers.map((b) => (
                <div key={b.id} className={rowCls}>
                  <span className="truncate font-medium text-[var(--admin-text)]">
                    {b.email}
                  </span>
                  <Badge color="white">opted out</Badge>
                </div>
              ))}
            </div>
            <Pager nav={optOutNav} total={optedOutTotal} noun="buyers" />
          </>
        )}
      </section>
    </div>
  );
}
