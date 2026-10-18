import { Send } from "lucide-react";
import { DAILY_CAP, type KindCounts } from "@/lib/mail";

/**
 * Kinds worth naming on the card. Campaign kinds are grouped as "Recovery"
 * rather than listed one by one: the question this card answers is where the
 * budget went, not which of four templates it went to.
 */
const KIND_LABELS: { key: string; label: string; color: string }[] = [
  { key: "welcome", label: "Welcome", color: "#90a8ed" },
  { key: "receipt", label: "Receipts", color: "#23a094" },
  { key: "launch", label: "Product emails", color: "#ff90e8" },
  { key: "recovery", label: "Recovery", color: "#c026a0" },
  { key: "other", label: "Other", color: "#ffc900" },
];

const NAMED = new Set(["welcome", "receipt", "launch"]);
const RECOVERY = new Set([
  "abandoned_cart",
  "payment_failed",
  "cart_discount",
  "delivery_resend",
]);

/** Fold the raw per-kind tally into the five buckets the card shows. */
function bucket(byKind: KindCounts): Record<string, number> {
  const out: Record<string, number> = {
    welcome: 0,
    receipt: 0,
    launch: 0,
    recovery: 0,
    other: 0,
  };
  for (const [kind, n] of Object.entries(byKind)) {
    if (NAMED.has(kind)) out[kind] += n;
    else if (RECOVERY.has(kind)) out.recovery += n;
    else out.other += n;
  }
  return out;
}

/**
 * The daily budget is shared by every email the store sends, so the breakdown
 * matters: a launch can only use what welcomes and receipts left behind.
 */
export function QuotaCard({
  remaining,
  usedToday,
  byKind,
}: {
  remaining: number;
  usedToday: number;
  byKind: KindCounts;
}) {
  const counts = bucket(byKind);
  // "Other" only earns a line when something actually landed in it.
  const rows = KIND_LABELS.filter(
    (k) => counts[k.key] > 0 || k.key !== "other"
  );
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 sm:col-span-2 lg:col-span-1">
      <div className="flex items-start justify-between">
        <span className="text-sm font-medium text-[var(--admin-muted)]">
          Quota left today
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff90e8]/15 text-[#c026a0]">
          <Send size={18} />
        </span>
      </div>
      <div className="mt-2 text-2xl font-bold text-[var(--admin-text)]">
        {remaining} / {DAILY_CAP}
      </div>
      <div className="mt-1 text-xs text-[var(--admin-muted)]">
        {usedToday} sent today · resets at 00:00 UTC
      </div>

      {/* Where today's sends went */}
      <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-[var(--admin-hover)]">
        {KIND_LABELS.map((k) =>
          counts[k.key] > 0 ? (
            <span
              key={k.key}
              style={{
                width: `${(counts[k.key] / DAILY_CAP) * 100}%`,
                backgroundColor: k.color,
              }}
            />
          ) : null
        )}
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {rows.map((k) => (
          <li
            key={k.key}
            className="flex items-center gap-2 text-xs text-[var(--admin-muted)]"
          >
            <span
              className="h-2 w-2 flex-shrink-0 rounded-full"
              style={{ backgroundColor: k.color }}
            />
            <span className="flex-1">{k.label}</span>
            <span className="font-semibold text-[var(--admin-text)]">
              {counts[k.key]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
