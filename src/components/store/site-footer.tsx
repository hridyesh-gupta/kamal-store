import Link from "next/link";
import { getSettings } from "@/lib/settings";

export async function SiteFooter() {
  const settings = await getSettings();
  return (
    <footer className="mt-16 border-t border-black bg-background">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold">
          © {new Date().getFullYear()} {settings.storeName}
        </p>
        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-muted">
          <Link href="/terms" className="hover:text-black hover:underline">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-black hover:underline">
            Privacy
          </Link>
          <Link href="/refund" className="hover:text-black hover:underline">
            Refunds
          </Link>
          <Link href="/contact" className="hover:text-black hover:underline">
            Contact
          </Link>
        </nav>
      </div>
    </footer>
  );
}
