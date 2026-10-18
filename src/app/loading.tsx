import { Spinner } from "@/components/ui/spinner";

// Storefront loading state (covers landing, product, checkout, purchases, legal
// unless a nested loading.tsx overrides it).
export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--store-bg)] text-[var(--store-fg)]">
      <Spinner />
    </div>
  );
}
