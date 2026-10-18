import { fmtAge, fmtDateTime } from "@/lib/admin-format";
import { timerLooksAlive } from "@/lib/workflows";
import { Panel } from "@/components/admin/ui";
import { CopyBlock } from "@/components/admin/copy-block";

/**
 * Whether the scheduler is actually calling us, and how to set it up.
 *
 * The "last called" line is the point of this panel. A scheduler can stop
 * working silently - a changed URL, an expired permission, a deleted job - and
 * without this the automation would simply go quiet and you would find out
 * weeks later when nobody had been chased. The commands live on the screen
 * rather than in a document because the day you want them is months from now,
 * and a document written today will have drifted by then.
 */
export function TimerPanel({
  lastSeenAt,
  secretSet,
}: {
  lastSeenAt: Date | null;
  secretSet: boolean;
}) {
  const healthy = timerLooksAlive(lastSeenAt);

  return (
    <Panel
      title="The timer"
      desc="Your app sleeps when nobody is visiting, so it cannot run its own clock. Something outside has to call it on a schedule. Until you set this up, automation only runs when you press Run now."
    >
      <div
        className={`rounded-xl px-4 py-3 text-sm font-semibold ${
          healthy
            ? "bg-[#1f9d55]/15 text-[#1f9d55]"
            : "bg-[#ffc900]/20 text-[#8a6d00]"
        }`}
      >
        {lastSeenAt === null ? (
          <>The timer has never called this store.</>
        ) : healthy ? (
          <>Timer last called {fmtAge(lastSeenAt)}.</>
        ) : (
          <>
            Timer last called {fmtAge(lastSeenAt)} ({fmtDateTime(lastSeenAt)}).
            That is longer ago than expected, so it may have stopped.
          </>
        )}
      </div>

      <ol className="mt-5 flex flex-col gap-5">
        <li>
          <p className="text-sm font-semibold text-[var(--admin-text)]">
            1. Give the store a secret
          </p>
          {secretSet ? (
            <p className="mt-1 text-sm text-[var(--admin-muted)]">
              Done. <code className="rounded bg-[var(--admin-hover)] px-1 py-0.5 text-xs">CRON_SECRET</code>{" "}
              is set on this deployment. Use the same value in step 2.
            </p>
          ) : (
            <>
              <p className="mt-1 mb-2 text-sm text-[var(--admin-muted)]">
                <b className="text-[var(--admin-text)]">Not set yet.</b> The
                timer address refuses every call until it is, which is
                deliberate: anything that can email your customers fails closed
                rather than open. Make a random value, store it, and attach it
                without disturbing your other settings.
              </p>
              <CopyBlock
                label="generate a secret"
                command={`# Generate a random secret value
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Add CRON_SECRET to your environment variables
# (Vercel: Project Settings > Environment Variables)
# Then redeploy for the change to take effect.`}
              />
              <p className="text-xs text-[var(--admin-muted)]">
                On Vercel you can set up a cron job via vercel.json, or use an
                external scheduler to call your /api/cron endpoint.
              </p>
            </>
          )}
        </li>

        <li>
          <p className="text-sm font-semibold text-[var(--admin-text)]">
            2. Switch the timer on
          </p>
          <p className="mt-1 mb-2 text-sm text-[var(--admin-muted)]">
            Set up a scheduler to call the store every 15 minutes, and the line
            at the top of this panel will start reporting it.
          </p>
          <CopyBlock
            label="test the endpoint"
            command={`# Replace YOUR_STORE_URL and YOUR_CRON_SECRET
# Should answer 401 Unauthorized (no secret)
curl -i YOUR_STORE_URL/api/cron

# Should answer with a summary of what ran
curl -i -H "x-cron-secret: YOUR_CRON_SECRET" YOUR_STORE_URL/api/cron`}
          />
        </li>

        <li>
          <p className="text-sm font-semibold text-[var(--admin-text)]">
            3. Check it, or switch it off again
          </p>
          <p className="mt-1 mb-2 text-sm text-[var(--admin-muted)]">
            The first command proves the address is protected: with no secret it
            must answer 401. Use the master switch above to stop everything
            quickly.
          </p>
          <CopyBlock
            label="verify protection"
            command={`# should answer 401 Unauthorized
curl -i YOUR_STORE_URL/api/cron

# should answer with a summary of what ran
curl -i -H "x-cron-secret: YOUR_CRON_SECRET" YOUR_STORE_URL/api/cron`}
          />
        </li>
      </ol>
    </Panel>
  );
}
