import { cache } from "react";
import { prisma } from "./prisma";

// The store's Settings is a single row keyed "singleton". This lazily creates
// it with defaults so callers never deal with a null.
//
// Wrapped in React's `cache` so the several components that need settings on
// one page — root layout for the theme, header, footer, the page itself —
// share a single query per request instead of each issuing their own.
export const getSettings = cache(async () => {
  const existing = await prisma.settings.findUnique({
    where: { id: "singleton" },
  });
  if (existing) return existing;
  return prisma.settings.create({ data: { id: "singleton" } });
});

export type StoreSettings = Awaited<ReturnType<typeof getSettings>>;

/** Only "light" and "dark" are real themes; anything else falls back. */
export function themeOf(value: string, fallback: "light" | "dark") {
  return value === "light" || value === "dark" ? value : fallback;
}

/**
 * Hero images for the store landing page. Stored as a JSON array of URLs, so a
 * hand-edited or truncated value must never take the storefront down with it.
 */
export function parseHeroImages(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? arr.filter((u): u is string => typeof u === "string" && u.length > 0)
      : [];
  } catch {
    return [];
  }
}
