"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { deleteUnreferencedFiles } from "@/lib/r2-cleanup";
import { parseHeroImages } from "@/lib/settings";
import { sanitizeRichText, isBlankRichText } from "@/lib/rich-text";

/** Only "light" and "dark" reach the database; anything else takes the default. */
function theme(value: string, fallback: "light" | "dark") {
  return value === "light" || value === "dark" ? value : fallback;
}

/** The image uploaders post a JSON array of public URLs in a hidden input. */
function parseUrlList(raw: FormDataEntryValue | null): string[] {
  try {
    const arr = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(arr)
      ? arr.filter((u): u is string => typeof u === "string" && u.length > 0)
      : [];
  } catch {
    return [];
  }
}

/** HTML from the admin editor, allowlisted and normalised to "" when blank. */
function cleanRichText(raw: FormDataEntryValue | null): string {
  const html = sanitizeRichText(String(raw ?? ""));
  return isBlankRichText(html) ? "" : html;
}

export async function updateSettings(formData: FormData) {
  await requireAdmin();
  // Branding images the store currently uses, so a replaced logo or a hero
  // image dropped from the tray can be cleaned up after the write.
  const previous = await prisma.settings.findUnique({
    where: { id: "singleton" },
    select: { logoUrl: true, avatarUrl: true, coverUrl: true, heroImages: true },
  });
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const n = (k: string) => Math.max(0, Number.parseInt(s(k), 10) || 0);
  const data = {
    storeName: s("storeName") || "My Store",
    tagline: s("tagline"),
    // Rich text from the editor, re-sanitised here rather than trusted.
    // The tagline stays plain: it is the site's meta description and the
    // page's h1, neither of which is better for carrying markup.
    bio: cleanRichText(formData.get("bio")),
    logoUrl: s("logoUrl"),
    avatarUrl: s("avatarUrl"),
    twitter: s("twitter"),
    instagram: s("instagram"),
    website: s("website"),
    primarySocial: s("primarySocial") || "twitter",
    contactEmail: s("contactEmail"),
    contactPhone: s("contactPhone"),
    contactAddress: s("contactAddress"),
    currencyMode: s("currencyMode") || "auto",
    // Header social-proof line (blank rating hides it on the storefront).
    headerRating: s("headerRating"),
    headerReviewCount: n("headerReviewCount"),
    headerProductCount: n("headerProductCount"),
    // Admin dashboard heading + subtitle.
    dashboardGreeting: s("dashboardGreeting") || "Good morning",
    dashboardSubtitle: s("dashboardSubtitle"),
    // Gumroad's trophy next to the store name on product pages.
    topCreator: formData.get("topCreator") === "on",
    // Themes, one per surface.
    adminTheme: theme(s("adminTheme"), "light"),
    storeTheme: theme(s("storeTheme"), "dark"),
    // Store landing hero carousel: JSON array of URLs from the uploader.
    heroImages: JSON.stringify(parseUrlList(formData.get("heroImages"))),
  };
  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: data,
    create: { id: "singleton", ...data },
  });
  if (previous) {
    await deleteUnreferencedFiles([
      previous.logoUrl,
      previous.avatarUrl,
      previous.coverUrl,
      ...parseHeroImages(previous.heroImages),
    ]);
  }

  // The theme lives on <body> in the root layout, so a change has to clear
  // every storefront page, not just the ones that read a named field.
  revalidatePath("/", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/settings");
  // Contact/legal pages read these values.
  for (const p of ["/contact", "/terms", "/privacy", "/refund"]) {
    revalidatePath(p);
  }
}

/**
 * Flip one surface's theme on its own. The topbar toggle in the admin shell
 * calls this so the choice survives a reload and a different browser — the
 * database is the only source of truth for the theme, which is what lets the
 * server render the right colors on the first paint.
 */
export async function setTheme(
  surface: "admin" | "store",
  value: "light" | "dark"
) {
  await requireAdmin();
  const next = value === "dark" ? "dark" : "light";
  const data =
    surface === "admin" ? { adminTheme: next } : { storeTheme: next };
  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: data,
    create: { id: "singleton", ...data },
  });
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
}
