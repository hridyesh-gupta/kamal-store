import { RefreshCw } from "lucide-react";
import { reconcileNow } from "@/app/actions/reconcile-actions";
import { summariseReconcile, type ReconcileReport } from "@/lib/reconcile";
import { SubmitButton } from "@/components/admin/submit-button";

/**
 * "Check with Razorpay" — the manual half of reconciliation.
 *
 * Sits under the Payments checks because that is where the admin first learns
 * they have unsettled orders. The scheduled run (once it is switched on) calls
 * exactly the same code, so this button is never the poor relation: it is the
 * same job, triggered by a person instead of a clock.
 */
export function ReconcilePanel({
  report,
  configured,
}: {
  report?: ReconcileReport;
  configured: boolean;
}) {
  return (
    <div className="mt-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-hover)] p-4">
      <p className="text-sm font-semibold text-[var(--admin-text)]">
        Ask Razorpay what happened
      </p>
      <p className="mt-1 text-sm text-[var(--admin-muted)]">
        Checks every unsettled order against Razorpay. Anything that was really
        paid is delivered immediately - files, licence key and receipt. Declined
        payments are marked failed. Orders where nobody ever tried to pay are
        left alone as abandoned checkouts. Safe to run as often as you like.
      </p>

      <form action={reconcileNow} className="mt-3">
        <SubmitButton
          icon={<RefreshCw size={15} />}
          pendingLabel="Checking..."
          size="sm"
          disabled={!configured}
        >
          Check with Razorpay
        </SubmitButton>
      </form>

      {!configured && (
        <p className="mt-2 text-sm text-[var(--admin-muted)]">
          Razorpay keys aren&apos;t set, so there is nothing to check against.
        </p>
      )}

      {report && <ReconcileResult report={report} />}
    </div>
  );
}

/** What the last run found, one sentence per kind of answer. */
function ReconcileResult({ report }: { report: ReconcileReport }) {
  const { headline, lines } = summariseReconcile(report);
  return (
    <div className="mt-3 border-t border-[var(--admin-border)] pt-3">
      <p className="text-sm font-semibold text-[var(--admin-text)]">
        {headline}
      </p>
      {lines.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {lines.map((line) => (
            <li
              key={line}
              className="flex gap-2 text-sm text-[var(--admin-muted)]"
            >
              <span aria-hidden className="text-[var(--admin-muted)]">
                •
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
