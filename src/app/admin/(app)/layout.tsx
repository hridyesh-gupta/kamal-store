import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { getSettings, themeOf } from "@/lib/settings";
import { slugify } from "@/lib/utils";
import { AdminChrome } from "@/components/admin/admin-chrome";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  const settings = await getSettings();
  // Read here rather than in the client so the rail renders at its stored
  // width on the first paint instead of snapping shut after hydration.
  const collapsed =
    (await cookies()).get("admin-sidebar")?.value === "collapsed";
  const handle = slugify(settings.storeName).replace(/-/g, "") || "store";

  return (
    // The theme comes from the database rather than localStorage, so it is
    // already correct in the server's HTML — no pre-paint script, no flash,
    // and the same choice on every browser you sign in from.
    <div className="admin-root" data-theme={themeOf(settings.adminTheme, "light")}>
      <AdminChrome
        account={{
          storeName: settings.storeName,
          handle,
          avatarUrl: settings.avatarUrl,
        }}
        defaultCollapsed={collapsed}
      >
        {children}
      </AdminChrome>
    </div>
  );
}
