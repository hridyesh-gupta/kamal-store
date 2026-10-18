import { Send } from "lucide-react";
import { fmtDate } from "@/lib/admin-format";
import { announceProduct } from "@/app/actions/announce-actions";
import { Panel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { productStatus } from "@/lib/product-status";
import { SubmitButton } from "@/components/admin/submit-button";

export type AnnouncementRow = {
  id: string;
  name: string;
  coverImageUrl: string;
  accentColor: string;
  published: boolean;
  archived: boolean;
  announcedAt: Date | null;
  alreadyEmailed: number;
  pending: number;
  batch: number;
};

/** Product launch emails to the mailing list. Moved here unchanged. */
export function AnnouncementsTab({
  rows,
  configured,
  remaining,
}: {
  rows: AnnouncementRow[];
  configured: boolean;
  remaining: number;
}) {
  return (
    <Panel
      title="Product announcements"
      desc="Pick a product and email the next batch of subscribers who haven't heard about it yet. Progress is saved, so you can resume tomorrow when the daily quota resets."
    >
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--admin-muted)]">No products yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((p) => {
            const canSend = configured && p.published && p.batch > 0;
            const label = p.archived
              ? "Unhide first"
              : !p.published
                ? "Publish first"
              : p.pending === 0
                ? "All caught up"
                : remaining === 0
                  ? "Quota used up"
                  : `Email next ${p.batch}`;
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--admin-border)] p-3"
              >
                <div
                  className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-lg"
                  style={{ backgroundColor: p.accentColor }}
                >
                  {p.coverImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.coverImageUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold text-[var(--admin-text)]">
                      {p.name}
                    </span>
                    <Badge color={productStatus(p).color}>
                      {productStatus(p).label}
                    </Badge>
                    {p.announcedAt && (
                      <span className="text-xs text-[var(--admin-muted)]">
                        first sent {fmtDate(p.announcedAt)}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--admin-muted)]">
                    {p.alreadyEmailed} emailed · {p.pending} pending
                    {p.pending > p.batch && p.batch > 0
                      ? ` · ${p.pending - p.batch} waits for tomorrow`
                      : ""}
                  </div>
                </div>

                <form action={announceProduct.bind(null, p.id)}>
                  <SubmitButton
                    disabled={!canSend}
                    pendingLabel={`Sending ${p.batch}…`}
                    icon={<Send size={15} />}
                    className="disabled:bg-[var(--admin-hover)] disabled:text-[var(--admin-muted)] disabled:opacity-100"
                  >
                    {label}
                  </SubmitButton>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
