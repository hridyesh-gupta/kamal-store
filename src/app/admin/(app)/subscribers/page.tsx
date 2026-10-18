import { redirect } from "next/navigation";

/**
 * The Emails screen moved to /admin/emails when it grew tabs. This keeps old
 * links and bookmarks working rather than 404ing them.
 */
export default async function SubscribersRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  if (!query.has("tab")) query.set("tab", "announcements");
  redirect(`/admin/emails?${query.toString()}`);
}
