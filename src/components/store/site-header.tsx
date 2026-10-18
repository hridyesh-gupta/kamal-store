import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { CurrencyAutoDetect } from "./currency-auto-detect";

export async function SiteHeader() {
  const settings = await getSettings();

  return (
    <header className="w-full border-b border-black bg-background">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          {settings.logoUrl ? (
            // A logo image stands in for the store name in the header.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logoUrl}
              alt={settings.storeName}
              className="h-8 w-auto max-w-[220px] object-contain"
            />
          ) : (
            <>
              {settings.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={settings.avatarUrl}
                  alt={settings.storeName}
                  className="h-8 w-8 gum-border rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center gum-border rounded-full bg-pink text-sm font-extrabold">
                  {settings.storeName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="text-lg font-extrabold tracking-tight">
                {settings.storeName}
              </span>
            </>
          )}
        </Link>

        <CurrencyAutoDetect />
      </div>
    </header>
  );
}
