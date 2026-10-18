import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { plainText } from "@/lib/rich-text";
import { computeChargeBase, formatMoney, startingPriceIn } from "@/lib/money";
import { resolveOfferDiscount } from "@/lib/offer-discount";
import { bumpPrice } from "@/lib/offers";
import { loadOrderBumps } from "@/lib/order-bumps";
import type { Currency } from "@/lib/constants";
import { StoreHeader } from "@/components/store/store-header";
import { StoreFooter } from "@/components/store/store-footer";
import { CheckoutForm } from "@/components/store/checkout-form";
import { CheckoutLineItem } from "@/components/store/checkout-line-item";
import { OfferGroups } from "@/components/store/offer-groups";
import { VisitBeacon } from "@/components/store/visit-beacon";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ currency?: string; amount?: string; offer?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const [product, settings] = await Promise.all([
    prisma.product.findUnique({
      where: { slug },
      include: {
        // A bundle lists what it contains under its line, as Gumroad's cart does.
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
              },
            },
          },
        },
      },
    }),
    getSettings(),
  ]);
  if (!product || !product.published) notFound();

  // The query string only carries a *preference*. computeChargeBase resolves it
  // against what the product is actually priced in, so a link asking for INR on
  // a dollars-only product gets a dollar checkout rather than a free one — the
  // same resolution createCheckoutOrder redoes before it charges anything.
  const preferred: Currency = sp.currency === "usd" ? "USD" : "INR";
  const chosen = sp.amount ? parseInt(sp.amount, 10) : undefined;

  // Re-read here rather than trusting a percentage in the query string. This
  // is display only — createCheckoutOrder resolves the same row again before
  // it charges anything.
  const offer = await resolveOfferDiscount(sp.offer, product.id);
  const offerPercent = offer?.discountPercent ?? 0;

  const { currency, amount: baseAmount } = computeChargeBase(
    product,
    preferred,
    chosen,
    offerPercent
  );
  // A fixed price's saving is shown as its own line, so the form needs the
  // price before the offer as well. Under pay-what-you-want the offer lowered
  // the minimum instead, and there is no "before" figure to subtract from.
  const listAmount = product.payWhatYouWant
    ? baseAmount
    : computeChargeBase(product, preferred, chosen).amount;

  const included = product.bundleItems.map((item) => item.product.id);

  const [bumpRows, offers] = await Promise.all([
    loadOrderBumps(product.id),
    // Offers ticked for checkout: cross-sells, and upsells that are bundles
    // including this product. Never this product, or anything its bundle
    // already contains.
    prisma.upsell.findMany({
      where: {
        productId: product.id,
        active: true,
        onCheckoutPage: true,
        offerProduct: { published: true, id: { notIn: [product.id, ...included] } },
        OR: [
          { type: "cross_sell" },
          {
            type: "upsell",
            offerProduct: {
              isBundle: true,
              bundleItems: { some: { productId: product.id } },
            },
          },
        ],
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: {
        offerProduct: {
          include: { reviews: { select: { rating: true, published: true } } },
        },
      },
    }),
  ]);

  // Order bumps are priced on the server; the form only echoes these numbers,
  // and createCheckoutOrder recomputes them before charging anything. A bump
  // with no price in this order's currency is dropped: it shares one payment
  // with the parent, so there is no second currency to put it in.
  const bumps = bumpRows.flatMap((b) => {
    const price = bumpPrice(b.offerProduct, b.discountPercent, currency);
    if (price === null) return [];
    return [
      {
        id: b.id,
        title: b.title,
        description: b.description || plainText(b.offerProduct.summary, 140),
        discountPercent: b.discountPercent,
        name: b.offerProduct.name,
        coverImageUrl: b.offerProduct.coverImageUrl,
        accentColor: b.offerProduct.accentColor,
        // The struck-through "before" figure has to come from the same
        // pay-what-you-want-aware helper as the price itself, or a PWYW
        // product shows "₹0" crossed out next to a real number.
        listPrice: startingPriceIn(b.offerProduct, currency) ?? 0,
        price,
      },
    ];
  });

  return (
    <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
      {/* Without this the funnel has no middle: the home and product pages were
          counted, but reaching checkout was invisible, so there was no way to
          tell "nobody looks at this product" from "everybody looks and then
          balks at the price". */}
      <VisitBeacon path={`/checkout/${slug}`} productId={product.id} />
      <StoreHeader />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6">
        <Link
          href={`/l/${slug}`}
          className="text-sm text-[var(--store-fg-mute)] hover:text-[var(--store-fg)] hover:underline"
        >
          ← Back to product
        </Link>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Checkout</h1>

        <div className="mt-6">
          <CheckoutForm
            productId={product.id}
            currency={currency}
            baseAmount={baseAmount}
            listAmount={listAmount}
            payWhatYouWant={product.payWhatYouWant}
            bumps={bumps}
            offerId={offer?.id ?? ""}
            offerPercent={offerPercent}
            lineItem={
              <CheckoutLineItem
                name={product.name}
                href={`/l/${product.slug}`}
                coverImageUrl={product.coverImageUrl}
                accentColor={product.accentColor}
                creatorName={settings.storeName}
                priceLabel={listAmount === 0 ? "Free" : formatMoney(listAmount, currency)}
                bundle={product.bundleItems.map(({ product: item }) => ({
                  id: item.id,
                  name: item.name,
                  href: item.published ? `/l/${item.slug}` : null,
                  coverImageUrl: item.coverImageUrl,
                  accentColor: item.accentColor,
                }))}
              />
            }
            offers={
              offers.length > 0 ? <OfferGroups offers={offers} currency={currency} /> : null
            }
          />
        </div>
      </main>
      <StoreFooter />
    </div>
  );
}
