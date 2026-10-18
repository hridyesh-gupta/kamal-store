import type { Metadata } from "next";
import "./globals.css";
import { mabry } from "./fonts";
import { getSettings, themeOf } from "@/lib/settings";
import { plainText } from "@/lib/rich-text";
import { toStoreChrome } from "@/lib/store-chrome";
import { StoreChromeProvider } from "@/components/store/store-chrome";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    title: {
      default: settings.storeName,
      template: `%s · ${settings.storeName}`,
    },
    // The bio is rich text; a meta description cannot render tags.
    description:
      settings.tagline ||
      plainText(settings.bio, 160) ||
      "Digital products store",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getSettings();

  // The storefront palette is resolved on the server, so the first paint is
  // already the right colors — a client-side toggle would flash the wrong
  // theme on every navigation. Admin pages nest their own .admin-root inside
  // this and read a separate --admin-* set, so the two never collide.
  return (
    <html lang="en" className={`${mabry.variable} h-full`}>
      <body
        className="store-root min-h-full flex flex-col bg-[var(--store-bg)] text-[var(--store-fg)]"
        data-theme={themeOf(settings.storeTheme, "dark")}
      >
        {/* The error page is a client component and can't load settings, so
            the header and footer's data is handed down from here. */}
        <StoreChromeProvider chrome={toStoreChrome(settings)}>
          {children}
        </StoreChromeProvider>
      </body>
    </html>
  );
}
