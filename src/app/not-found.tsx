import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { StoreHeader } from "@/components/store/store-header";
import { StoreFooter } from "@/components/store/store-footer";
import { StatusCard, STATUS_BUTTON } from "@/components/store/status-card";

// The storefront's 404: an address that matches nothing, or a product,
// checkout or purchase link that doesn't exist. Admin screens have their own,
// inside the admin shell.
export default async function NotFound() {
  const { storeName } = await getSettings();
  return (
    <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
      {/* A not-found file can't export metadata; React puts this in the head. */}
      <title>{`Page not found · ${storeName}`}</title>
      <StoreHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <StatusCard
          label="404"
          title="Page not found"
          actions={
            <Link href="/" className={STATUS_BUTTON.primary}>
              Back to store
            </Link>
          }
        >
          This link is broken, or the page has been removed.
        </StatusCard>
      </main>
      <StoreFooter />
    </div>
  );
}
