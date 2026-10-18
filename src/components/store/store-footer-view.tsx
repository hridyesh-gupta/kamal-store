import Link from "next/link";
import type { StoreChrome } from "@/lib/store-chrome";
import { SocialIconLink, splitSocials } from "./social-links";

// Shared storefront footer markup: secondary social handles, policy links, and
// "Powered by Gumroad". The primary handle lives in the header. Takes its data
// as props for the same reason as StoreHeaderView.
export function StoreFooterView({ chrome }: { chrome: StoreChrome }) {
  const { rest } = splitSocials(chrome);

  return (
    <footer className="mt-16 border-t border-[var(--store-line)]">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-4 px-6 py-8 text-center sm:px-10">
        {rest.length > 0 && (
          <div className="flex items-center gap-2">
            {rest.map((item) => (
              <SocialIconLink key={item.key} item={item} />
            ))}
          </div>
        )}

        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-[var(--store-fg-mute)]">
          <Link href="/terms" className="hover:text-[var(--store-fg)]">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-[var(--store-fg)]">
            Privacy
          </Link>
          <Link href="/refund" className="hover:text-[var(--store-fg)]">
            Refunds
          </Link>
          <Link href="/contact" className="hover:text-[var(--store-fg)]">
            Contact
          </Link>
        </nav>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 opacity-45 transition-opacity hover:opacity-70"
        >
          <span className="text-sm text-[var(--store-fg)]">Powered by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.svg"
            alt="Gumroad"
            width={80}
            height={12}
            style={{ filter: "var(--store-logo-filter)" }}
          />
        </Link>
      </div>
    </footer>
  );
}
