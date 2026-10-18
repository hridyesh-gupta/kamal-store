import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { runAutomation } from "@/lib/automation";
import { safeEqual } from "@/lib/auth";

/**
 * The address the scheduler calls.
 *
 * Cloud Run stops the container when nobody is visiting, so the app cannot keep
 * its own timer - a setTimeout here would simply never fire. "Automatic" means
 * something outside calls this on a schedule (Google Cloud Scheduler, every 15
 * minutes) and the app does its work while awake.
 *
 * It runs exactly the same `runAutomation()` as the Run now button. A button
 * that runs different code from the timer is a button that tests nothing.
 */

function unauthorised() {
  // 401 without a hint: this URL is on the public internet, and telling a
  // stranger whether the secret is merely wrong or entirely unset helps nobody.
  return new Response("Unauthorized", { status: 401 });
}

export async function GET() {
  const secret = process.env.CRON_SECRET;
  // No secret configured means the endpoint is shut, not open. Failing closed
  // is the only safe default for something that can send email.
  if (!secret) return unauthorised();

  // Constant-time: `!==` stops at the first differing character, which lets
  // the secret be recovered one character at a time from response timings.
  const provided = (await headers()).get("x-cron-secret") ?? "";
  if (!safeEqual(provided, secret)) return unauthorised();

  // Recorded before the work, so the Workflows screen can tell "the timer is
  // calling us and the run failed" apart from "the timer never called".
  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: { cronLastSeenAt: new Date() },
    create: { id: "singleton", cronLastSeenAt: new Date() },
  });

  try {
    const report = await runAutomation();
    return Response.json(report);
  } catch (e) {
    console.error("automation run failed", e);
    return Response.json({ ran: false, error: "failed" }, { status: 500 });
  }
}
