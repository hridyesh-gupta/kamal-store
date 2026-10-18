"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { setTheme } from "@/app/actions/settings-actions";
import {
  Home,
  Tag,
  LayoutGrid,
  Users,
  ShoppingCart,
  Mail,
  Workflow,
  DollarSign,
  BarChart3,
  Landmark,
  Compass,
  Library,
  SlidersHorizontal,
  HelpCircle,
  Settings,
  Search,
  Bell,
  Menu,
  Moon,
  Sun,
  ExternalLink,
  LogOut,
  ChevronDown,
  ShieldCheck,
  PanelLeft,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth-actions";
import { KeepScrollOnSave } from "./keep-scroll-on-save";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
};

const NAV: NavItem[] = [
  { href: "/admin", label: "Home", icon: Home },
  { href: "/admin/dashboard2", label: "Dashboard", icon: SlidersHorizontal },
  { href: "/admin/products", label: "Products", icon: Tag },
  { href: "/admin/sections", label: "Sections", icon: LayoutGrid },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/checkout", label: "Checkout", icon: ShoppingCart },
  { href: "/admin/emails", label: "Emails", icon: Mail },
  { href: "/admin/workflows", label: "Workflows", icon: Workflow },
  { href: "/admin/sales", label: "Sales", icon: DollarSign },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/payouts", label: "Payouts", icon: Landmark },
  { href: "/admin/discover", label: "Discover", icon: Compass },
  { href: "/admin/library", label: "Library", icon: Library },
  { href: "/admin/help", label: "Help", icon: HelpCircle },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

function themeRoot(): HTMLElement | null {
  return document.querySelector(".admin-root");
}

/**
 * The admin theme lives on the .admin-root element, rendered there by the
 * layout from the stored setting, so it's already correct by the time React
 * hydrates. Subscribing to the attribute keeps the toggle's icon in step
 * without React owning a second copy of the value.
 */
function subscribeTheme(onChange: () => void) {
  const root = themeRoot();
  if (!root) return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const isDarkNow = () => themeRoot()?.getAttribute("data-theme") === "dark";
// Server and client agree: the attribute is rendered from the stored theme,
// so this only ever needs a value for the very first render pass.
const isDarkOnServer = () => false;

export function AdminChrome({
  account,
  defaultCollapsed = false,
  children,
}: {
  account: { storeName: string; handle: string; avatarUrl: string };
  /** Rendered by the server from a cookie, so the rail never flashes open. */
  defaultCollapsed?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  // A per-device layout preference, so it lives in a cookie rather than the
  // database — and a cookie rather than localStorage so the server can render
  // the right width immediately instead of the rail snapping shut on load.
  const toggleSidebar = () => {
    setCollapsed((current) => {
      const next = !current;
      document.cookie = `admin-sidebar=${next ? "collapsed" : "expanded"};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`;
      return next;
    });
  };
  const dark = useSyncExternalStore(subscribeTheme, isDarkNow, isDarkOnServer);

  // Dismiss the menus from whatever the user clicked to leave the page. While
  // any of them is open a full-screen scrim covers the app, so a menu link is
  // the only way to navigate out from under one.
  const closeMenus = () => {
    setDrawer(false);
    setProfileOpen(false);
    setAccountOpen(false);
  };

  // Flip the attribute first so the click feels instant, then persist. The
  // database is the source of truth (Settings → Theme shows the same value),
  // which is what lets the server render the right colors on first paint.
  const toggleTheme = () => {
    const root = themeRoot();
    if (!root) return;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    void setTheme("admin", next);
  };

  const initial = account.storeName.charAt(0).toUpperCase();

  const avatar = (size: string) =>
    account.avatarUrl ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={account.avatarUrl}
        alt=""
        className={`${size} rounded-full object-cover`}
      />
    ) : (
      <span
        className={`${size} flex items-center justify-center rounded-full bg-[#ff90e8]/25 text-sm font-bold text-[#c026a0]`}
      >
        {initial}
      </span>
    );

  const menuItemCls =
    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[var(--admin-text)] hover:bg-[var(--admin-hover)]";

  const sidebar = (
    <div className="flex h-full flex-col">
      <div
        className={`flex items-center py-5 ${collapsed ? "justify-center px-2" : "gap-2 px-5"}`}
      >
        {/* The mark is the expand affordance when collapsed, which is why it
            is a button rather than decoration. */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex items-center rounded-lg p-1 hover:bg-[var(--admin-hover)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={collapsed ? "/icon.png" : "/logo.svg"}
            alt="Gumroad"
            className={collapsed ? "h-6 w-6 rounded" : "h-5 w-auto"}
            style={collapsed ? undefined : { filter: "var(--logo-filter, none)" }}
          />
        </button>
        {!collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="ml-auto rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-hover)] hover:text-[var(--admin-text)]"
          >
            <PanelLeft size={16} />
          </button>
        )}
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={closeMenus}
              // Collapsed, the label becomes the tooltip: a rail of unlabelled
              // icons you have to memorise is not navigation.
              title={collapsed ? item.label : undefined}
              className={`flex items-center rounded-lg py-2 text-sm font-medium transition-colors ${
                collapsed ? "justify-center px-2" : "gap-3 px-3"
              } ${
                active
                  ? "bg-[#ff90e8]/15 text-[#c026a0]"
                  : "text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
              }`}
            >
              <Icon size={18} />
              {!collapsed && <span className="flex-1">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Account (dropdown → View store) */}
      <div className="relative border-t border-[var(--admin-border)] p-2">
        <button
          onClick={() => setAccountOpen((v) => !v)}
          title={collapsed ? account.storeName : undefined}
          className={`flex w-full items-center rounded-lg py-2 hover:bg-[var(--admin-hover)] ${
            collapsed ? "justify-center px-1" : "gap-3 px-2"
          }`}
        >
          {avatar("h-9 w-9")}
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <div className="truncate text-sm font-semibold text-[var(--admin-text)]">
                  {account.storeName}
                </div>
                <div className="truncate text-xs text-[var(--admin-muted)]">
                  @{account.handle}
                </div>
              </div>
              <ChevronDown size={15} className="text-[var(--admin-muted)]" />
            </>
          )}
        </button>
        {accountOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setAccountOpen(false)}
            />
            <div className="absolute bottom-full left-2 right-2 z-40 mb-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-1 shadow-lg">
              <Link
                href="/"
                target="_blank"
                onClick={closeMenus}
                className={menuItemCls}
              >
                <ExternalLink size={15} /> View store
              </Link>
              <Link
                href="/admin/login-sessions"
                onClick={closeMenus}
                className={menuItemCls}
              >
                <ShieldCheck size={15} /> Login sessions
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--admin-bg)] text-[var(--admin-text)]">
      {/* Desktop sidebar. The right edge is a hit target of its own, so the
          border itself toggles the rail as well as the two buttons inside. */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-[var(--admin-border)] bg-[var(--admin-panel)] transition-[width] duration-200 lg:block ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {sidebar}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute inset-y-0 -right-1 w-2 cursor-col-resize hover:bg-[#ff90e8]/40"
        />
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setDrawer(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-[var(--admin-border)] bg-[var(--admin-panel)]">
            {sidebar}
          </aside>
        </div>
      )}

      <div className={`transition-[padding] duration-200 ${collapsed ? "lg:pl-16" : "lg:pl-60"}`}>
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-[var(--admin-border)] bg-[var(--admin-panel)] px-4 py-3">
          <button
            onClick={() => setDrawer(true)}
            className="rounded-lg p-2 text-[var(--admin-text)] hover:bg-[var(--admin-hover)] lg:hidden"
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>

          {/* Search — pushed to the right */}
          <div className="relative ml-auto w-44 sm:w-72">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--admin-muted)]"
            />
            <form action="/admin/products">
              <input
                name="q"
                placeholder="Search products"
                className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] py-2 pl-9 pr-3 text-sm text-[var(--admin-text)] placeholder:text-[var(--admin-muted)] outline-none focus:border-[#ff90e8]"
              />
            </form>
          </div>

          {/* Notifications with a yellow dot */}
          <button
            className="relative rounded-lg p-2 text-[var(--admin-text)] hover:bg-[var(--admin-hover)]"
            aria-label="Notifications"
          >
            <Bell size={18} />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#ffc900] ring-2 ring-[var(--admin-panel)]" />
          </button>

          {/* Profile dropdown → theme toggle + log out */}
          <div className="relative">
            <button
              onClick={() => setProfileOpen((v) => !v)}
              className="flex items-center gap-1 rounded-lg p-1 hover:bg-[var(--admin-hover)]"
              aria-label="Account menu"
            >
              {avatar("h-8 w-8")}
              <ChevronDown size={14} className="text-[var(--admin-muted)]" />
            </button>
            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setProfileOpen(false)}
                />
                <div className="absolute right-0 z-40 mt-2 w-48 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-1 shadow-lg">
                  <button onClick={toggleTheme} className={menuItemCls}>
                    {dark ? <Sun size={15} /> : <Moon size={15} />}
                    {dark ? "Light mode" : "Dark mode"}
                  </button>
                  <form action={logoutAction}>
                    <button type="submit" className={menuItemCls}>
                      <LogOut size={15} /> Log out
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Collapsing the rail gives the content back the width, rather than
            leaving a wider empty margin around the same-sized page. */}
        <main
          className={`mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 ${
            collapsed ? "max-w-[1480px]" : "max-w-[1280px]"
          }`}
        >
          {children}
          {/* After the page on purpose: see the component. */}
          <KeepScrollOnSave />
        </main>
      </div>
    </div>
  );
}
