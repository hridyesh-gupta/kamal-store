import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { getCurrency } from "@/lib/currency";
import {
  formatMoney,
  formatStartingPrice,
  resolvePrice,
  startingPriceIn,
} from "@/lib/money";
import { resolveOfferDiscount } from "@/lib/offer-discount";
import { applyPercent, withOffer } from "@/lib/offers";
import { standalonePrice } from "@/lib/bundles";
import { resolveRating, resolveSalesCount } from "@/lib/ratings";
import { plainText, toRenderableHtml } from "@/lib/rich-text";
import { StoreHeader } from "@/components/store/store-header";
import { StoreFooter } from "@/components/store/store-footer";
import { BuyBox } from "@/components/store/buy-box";
import { OfferGroups } from "@/components/store/offer-groups";
import { ProductGallery } from "@/components/store/product-gallery";
import { MobilePurchaseBar } from "@/components/store/mobile-purchase-bar";
import { StickyProductBar } from "@/components/store/sticky-product-bar";
import { ProductMeta } from "@/components/store/product-meta";
import {
  BundleContents,
  type BundleContentsItem,
} from "@/components/store/bundle-contents";
import { CollapsibleDescription } from "@/components/store/collapsible-description";
import { RatingsPanel } from "@/components/store/ratings-panel";
import { VisitBeacon } from "@/components/store/visit-beacon";

/** The hero is what the sticky bar watches: it appears once this scrolls away. */
const HERO_ID = "product-hero";

async function loadProduct(slug: string) {
  return prisma.product.findUnique({
    where: { slug },
    include: {
      images: { orderBy: { position: "asc" } },
      reviews: {
        where: { published: true },
        orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      },
      // Only read for a bundle; an ordinary product has none.
      bundleItems: {
        orderBy: { position: "asc" },
        include: {
          product: {
            select: {
              id: true,
              slug: true,
              name: true,
              published: true,
              coverImageUrl: true,
              accentColor: true,
              priceInr: true,
              priceUsd: true,
              payWhatYouWant: true,
              minPriceInr: true,
              minPriceUsd: true,
              overrideRatings: true,
              overrideRatingAverage: true,
              overrideRatingCount: true,
              reviews: {
                where: { published: true },
                select: { rating: true, published: true },
              },
            },
          },
        },
      },
      // The upsells and cross-sells marked for the product page; order bumps
      // belong to the checkout. An upsell still has to be a bundle that
      // includes this product — the same thing and more.
      upsells: {
        where: {
          active: true,
          onProductPage: true,
          offerProduct: { published: true },
          OR: [
            { type: "cross_sell" },
            {
              type: "upsell",
              offerProduct: {
                isBundle: true,
                bundleItems: { some: { product: { slug } } },
              },
            },
          ],
        },
        orderBy: { position: "asc" },
        include: {
          offerProduct: {
            include: {
              reviews: {
                where: { published: true },
                select: { rating: true, published: true },
              },
            },
          },
        },
      },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await prisma.product.findUnique({ where: { slug } });
  if (!product) return { title: "Not found" };
  // The summary is rich text; a meta description cannot render tags.
  return { title: product.name, description: plainText(product.summary, 160) };
}

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ offer?: string }>;
}) {
  const { slug } = await params;
  const [currency, settings, product, sp] = await Promise.all([
    getCurrency(),
    getSettings(),
    loadProduct(slug),
    searchParams,
  ]);

  if (!product || !product.published) notFound();

  // Arriving from an offer card carries that offer's id. The row is re-read
  // here rather than trusting a percentage from the URL, so the page quotes
  // exactly what the checkout will charge — until now the card advertised a
  // discount and this page quoted full price.
  const offer = await resolveOfferDiscount(sp.offer, product.id);

  const salesCount = resolveSalesCount(
    product.overrideSalesCount,
    await prisma.order.count({
      where: { productId: product.id, status: "paid" },
    })
  );
  const rating = resolveRating(product, product.reviews);
  // `currency` is only the visitor's preference. When the product carries no
  // price in it, everything below — label, buy box, checkout link — switches
  // to the currency it *is* priced in rather than quoting a zero.
  const price = resolvePrice(product, currency);
  // One helper for every price string on the storefront, so the flag, the
  // sticky bar, the card and the launch email cannot drift apart again.
  const fullLabel = formatStartingPrice(price, product.payWhatYouWant);
  const offerPercent = offer?.discountPercent ?? 0;
  const startingAmount = applyPercent(price.startingAmount, offerPercent);
  const priceLabel = offerPercent
    ? formatStartingPrice(
        { ...price, amount: applyPercent(price.amount, offerPercent), startingAmount },
        product.payWhatYouWant
      )
    : fullLabel;

  // A bundle's price is struck through against what its products cost bought
  // one at a time — on the price flag and on each product in its list, as on
  // Gumroad — but only when the bundle really does cost less here.
  const standalone = product.isBundle
    ? standalonePrice(
        product.bundleItems.map((item) => item.product),
        price.currency
      )
    : null;
  const comparison =
    standalone !== null && startingAmount < standalone ? standalone : null;
  const oldPriceLabel =
    comparison === null ? undefined : formatMoney(comparison, price.currency);

  const bundleContents: BundleContentsItem[] = product.bundleItems.map(
    ({ product: item }) => {
      // In the bundle's currency when the product is sold in it, so the list
      // adds up to the struck-through total; otherwise in the one it is sold in.
      const own = startingPriceIn(item, price.currency);
      const resolved = resolvePrice(item, price.currency);
      return {
        id: item.id,
        name: item.name,
        href: item.published ? `/l/${item.slug}` : null,
        coverImageUrl: item.coverImageUrl,
        accentColor: item.accentColor,
        rating: resolveRating(item, item.reviews),
        priceLabel:
          own !== null
            ? formatMoney(own, price.currency)
            : formatMoney(resolved.startingAmount, resolved.currency),
      };
    }
  );

  // All product images feed the carousel; the square cover is a fallback.
  const galleryUrls = product.images.length
    ? product.images.map((img) => img.url)
    : product.coverImageUrl
      ? [product.coverImageUrl]
      : [];

  const checkoutHref = withOffer(
    // The floor with the offer already off: for pay-what-you-want that is the
    // lowest amount the checkout will accept, and a fixed price ignores it.
    `/checkout/${product.slug}?currency=${price.currency.toLowerCase()}&amount=${startingAmount}`,
    offer?.id
  );

  // The closing line of the ratings panel. It reads from the same admin-set
  // display values as the header line, and is hidden entirely when no rating
  // has been set rather than printed with a blank in the middle of it.
  const creator = settings.headerRating.trim()
    ? {
        rating: settings.headerRating.trim(),
        reviewCount: settings.headerReviewCount,
        productCount: settings.headerProductCount,
        storeUrl: "/",
      }
    : null;

  return (
    <div className="flex min-h-screen flex-col">
      <StoreHeader />
      <VisitBeacon path={`/l/${product.slug}`} productId={product.id} />

      <StickyProductBar
        name={product.name}
        priceLabel={priceLabel}
        oldPriceLabel={oldPriceLabel}
        flagColor={product.flagColor || product.accentColor}
        href={checkoutHref}
        rating={rating}
        watchId={HERO_ID}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 pb-28 sm:px-6 lg:pb-10">
        {/* One bordered card holds the whole product. The cover is the top of
            that card rather than a separate tile above it, the two columns are
            divided by a rule that runs the card's full height, and each block
            inside is separated by a rule of its own — the framing that makes
            the page read as a document instead of loose text on a background. */}
        <article className="border border-[var(--store-line)]">
          <div id={HERO_ID}>
            <ProductGallery
              images={galleryUrls}
              accentColor={product.accentColor}
              alt={product.name}
              frame="flush"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="min-w-0 border-b border-[var(--store-line)] lg:border-b-0 lg:border-r lg:border-[var(--store-line)]">
              <div className="px-5 py-5 sm:px-6 sm:py-6">
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {product.name}
                </h1>
              </div>

              <div className="border-t border-[var(--store-line)]">
                <ProductMeta
                  priceLabel={priceLabel}
                  oldPriceLabel={oldPriceLabel}
                  flagColor={product.flagColor || product.accentColor}
                  storeName={settings.storeName}
                  avatarUrl={settings.avatarUrl}
                  topCreator={settings.topCreator}
                  rating={rating}
                  salesCount={salesCount}
                />
              </div>

              {/* Straight after the price, where Gumroad puts it. */}
              {product.isBundle && bundleContents.length > 0 && (
                <div className="border-t border-[var(--store-line)]">
                  <BundleContents items={bundleContents} struck={comparison !== null} />
                </div>
              )}

              {product.summary && (
                <div className="border-t border-[var(--store-line)] px-5 py-5 sm:px-6">
                  <div
                    className="store-prose text-lg"
                    dangerouslySetInnerHTML={{ __html: toRenderableHtml(product.summary) }}
                  />
                </div>
              )}

              {product.description && (
                <div className="border-t border-[var(--store-line)] px-5 py-5 sm:px-6 sm:py-6">
                  <CollapsibleDescription html={toRenderableHtml(product.description)} />
                </div>
              )}
            </div>

            {/* Right rail: buy box, then ratings. Sticky from below the bar so
                the two never sit on top of each other. */}
            <aside className="lg:sticky lg:top-20 lg:h-fit lg:self-start">
              <BuyBox
                slug={product.slug}
                currency={price.currency}
                price={price.amount}
                payWhatYouWant={product.payWhatYouWant}
                minPrice={price.minAmount}
                salesCount={salesCount}
                rating={rating}
                offerId={offer?.id}
                offerPercent={offerPercent}
              />

              <RatingsPanel
                rating={rating}
                reviews={product.reviews.map((r) => ({
                  id: r.id,
                  authorName: r.authorName,
                  rating: r.rating,
                  comment: r.comment,
                  avatarUrl: r.avatarUrl,
                  verified: r.verified,
                }))}
                creator={creator}
              />
            </aside>
          </div>

          {/* The offers run across the bottom of the card, below both columns;
              on a phone that puts them after the buy box and the ratings. */}
          <OfferGroups offers={product.upsells} currency={currency} />
        </article>
      </main>

      <MobilePurchaseBar
        slug={product.slug}
        currency={price.currency}
        price={startingAmount}
        payWhatYouWant={product.payWhatYouWant}
        offerId={offer?.id}
      />

      <StoreFooter />
    </div>
  );
}
