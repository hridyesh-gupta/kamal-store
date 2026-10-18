import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

// An admin link to something that no longer exists (a deleted product, say).
// Kept inside the admin shell, rather than falling through to the storefront's
// 404 with the store header on it.
export default function AdminNotFound() {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-8">
      <p className="text-sm font-medium text-[var(--admin-muted)]">404</p>
      <h1 className="mt-1 text-2xl font-bold text-[var(--admin-text)]">Not found</h1>
      <p className="mt-2 text-sm text-[var(--admin-muted)]">
        This doesn&apos;t exist, or it has been deleted.
      </p>
      <Link href="/admin" className={buttonClasses({ variant: "outline", className: "mt-5" })}>
        Back to Home
      </Link>
    </div>
  );
}
