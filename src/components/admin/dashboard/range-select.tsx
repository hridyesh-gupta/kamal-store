"use client";

import { useRouter } from "next/navigation";
import { RANGE_OPTIONS } from "@/lib/dashboard-types";

// Period picker for the real dashboard. Pushes ?range=<days>; the server page
// recomputes analytics for that window.
export function RangeSelect({ value }: { value: number }) {
  const router = useRouter();
  return (
    <select
      value={value}
      onChange={(e) => router.push(`/admin?range=${e.target.value}`)}
      className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-2 text-sm font-medium text-[var(--admin-text)] outline-none"
      aria-label="Date range"
    >
      {RANGE_OPTIONS.map((o) => (
        <option key={o.days} value={o.days}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
