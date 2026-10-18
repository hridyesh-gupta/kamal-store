import { StoreHeader } from "@/components/store/store-header";
import { StoreFooter } from "@/components/store/store-footer";

export const dynamic = "force-dynamic";

// Shared shell for the policy pages (Terms, Privacy, Refund, Contact), using
// the same header and footer as the rest of the store. The text sits in one
// bordered card, like the product page, with its title block ruled off from
// the policy itself (see .legal-prose .updated).
export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
      <StoreHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <article className="border border-[var(--store-line)]">
          <div className="legal-prose">{children}</div>
        </article>
      </main>
      <StoreFooter />
    </div>
  );
}
