import { getSettings, themeOf } from "@/lib/settings";

// The page itself is a client component, which can't export metadata.
export const metadata = { title: "Log in" };

/**
 * The sign-in screen is outside the admin shell — there is no session yet to
 * build one from — but it is still an admin screen. Without this it would
 * inherit the storefront's ground from <body> and render an admin-coloured
 * card on the shop's background.
 */
export default async function AdminLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getSettings();

  return (
    <div
      className="admin-root flex min-h-screen flex-col bg-[var(--admin-bg)] text-[var(--admin-text)]"
      data-theme={themeOf(settings.adminTheme, "light")}
    >
      {children}
    </div>
  );
}
