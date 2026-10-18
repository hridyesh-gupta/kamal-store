import { prisma } from "@/lib/prisma";
import { getSettings, parseHeroImages } from "@/lib/settings";
import { plainText, toRenderableHtml } from "@/lib/rich-text";
import { getCurrency } from "@/lib/currency";
import { resolveRating } from "@/lib/ratings";
import { resolvePrice } from "@/lib/money";
import { VisitBeacon } from "@/components/store/visit-beacon";
import { ProductGallery } from "@/components/store/product-gallery";
import { StoreHeader } from "@/components/store/store-header";
import { StoreFooter } from "@/components/store/store-footer";
import {
  StoreTabs,
  type StoreTabItem,
  type StoreGroup,
} from "@/components/store/store-tabs";

export default async function HomePage() {
  const [settings, currency, sections, products] = await Promise.all([
    getSettings(),
    getCurrency(),
    prisma.section.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true },
    }),
    prisma.product.findMany({
      where: { published: true },
      // Slot within the section first (set in Admin → Library), newest first
      // for anything never reordered.
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
      include: { reviews: { select: { rating: true, published: true } } },
    }),
  ]);

  // Split into Premium (paid) and Free Guides, each grouped by section in the
  // admin-defined order. Products without a section fall into a trailing
  // headless group. "Free" means the least a buyer can actually pay is zero —
  // not merely that the active currency's column is blank (a product priced
  // only in dollars is Premium for an Indian visitor too) and not merely that
  // pay-what-you-want is on (a ₹500 minimum is still ₹500).
  type Entry = { item: StoreTabItem; sectionId: string | null };
  const premiumEntries: Entry[] = [];
  const freeEntries: Entry[] = [];
  for (const p of products) {
    const entry: Entry = {
      sectionId: p.sectionId,
      item: {
        data: {
          slug: p.slug,
          name: p.name,
          summary: plainText(p.summary, 160),
          coverImageUrl: p.coverImageUrl,
          accentColor: p.accentColor,
          flagColor: p.flagColor,
          priceInr: p.priceInr,
          priceUsd: p.priceUsd,
          payWhatYouWant: p.payWhatYouWant,
          minPriceInr: p.minPriceInr,
          minPriceUsd: p.minPriceUsd,
        },
        rating: resolveRating(p, p.reviews),
      },
    };
    (resolvePrice(p, currency).isFree ? freeEntries : premiumEntries).push(entry);
  }

  const buildGroups = (entries: Entry[]): StoreGroup[] => {
    const groups: StoreGroup[] = [];
    for (const s of sections) {
      const items = entries
        .filter((e) => e.sectionId === s.id)
        .map((e) => e.item);
      if (items.length) groups.push({ title: s.title, items });
    }
    const ungrouped = entries
      .filter((e) => !e.sectionId || !sections.some((s) => s.id === e.sectionId))
      .map((e) => e.item);
    if (ungrouped.length) groups.push({ title: null, items: ungrouped });
    return groups;
  };

  const premium = buildGroups(premiumEntries);
  const free = buildGroups(freeEntries);
  const heroImages = parseHeroImages(settings.heroImages);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
      <VisitBeacon path="/" />
      <StoreHeader />

      {/* A standalone hero carousel, when one has been set. It is deliberately
          its own block: bordered on all four sides, with clear air beneath it,
          and joined to nothing below. Everything after it — pitch, tabs, grid —
          lays out exactly as it does without a hero. */}
      {heroImages.length > 0 && (
        <div className="mx-auto w-full max-w-[1320px] px-6 pt-8 sm:px-10">
          <ProductGallery
            images={heroImages}
            accentColor="transparent"
            alt={settings.storeName}
          />
        </div>
      )}

      {/* Creator pitch + tabs + product grid */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-6 py-12 sm:px-10">
        {(settings.tagline || settings.bio) && (
          <div className="mb-10">
            {settings.tagline && (
              <h1 className="whitespace-pre-line text-3xl font-medium leading-tight tracking-tight sm:text-4xl">
                {settings.tagline}
              </h1>
            )}
            {settings.bio && (
              <div
                className="store-prose mt-6 text-lg"
                dangerouslySetInnerHTML={{
                  __html: toRenderableHtml(settings.bio),
                }}
              />
            )}
          </div>
        )}

        {products.length === 0 ? (
          <div className="rounded-md border border-[var(--store-line-faint)] p-10 text-center text-[var(--store-fg-mute)]">
            No products published yet.
          </div>
        ) : (
          <StoreTabs premium={premium} free={free} currency={currency} />
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
