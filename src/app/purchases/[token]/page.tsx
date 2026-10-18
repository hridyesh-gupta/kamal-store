import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Download, ExternalLink, FileText, KeyRound, Link2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { getCurrency } from "@/lib/currency";
import { getSettings } from "@/lib/settings";
import { fmtDateTime } from "@/lib/admin-format";
import { deliveredProducts } from "@/lib/bundle-contents";
import { fileExtension, formatFileSize, isExternalLink } from "@/lib/product-files";
import type { Currency } from "@/lib/constants";
import { StoreHeader } from "@/components/store/store-header";
import { StoreFooter } from "@/components/store/store-footer";
import { ReviewForm } from "@/components/store/review-form";
import { OfferGroups } from "@/components/store/offer-groups";
import { StatusCard, STATUS_BUTTON } from "@/components/store/status-card";
import { CopyButton } from "@/components/store/copy-button";

export const metadata: Metadata = { title: "Your purchase" };

type DeliverableFile = { id: string; name: string; sizeBytes: number };

/** A product as this page shows it: enough to recognise and download it. */
type Deliverable = {
  id: string;
  name: string;
  accentColor: string;
  coverImageUrl: string;
  files: DeliverableFile[];
};

type Item = {
  orderId: string;
  token: string;
  amount: number;
  licenseKey: string;
  product: Deliverable;
  /** For a bundle: what it delivers, as recorded when it was bought. */
  contents: Deliverable[];
};

const buttonCls =
  "inline-flex shrink-0 items-center gap-1.5 border border-[var(--store-line)] px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-[var(--store-fg)] hover:text-[var(--store-bg)]";

function Thumb({ product, className }: { product: Deliverable; className: string }) {
  return (
    <div
      className={`shrink-0 overflow-hidden border border-[var(--store-line)] ${className}`}
      style={{ backgroundColor: product.accentColor }}
    >
      {product.coverImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.coverImageUrl} alt="" className="h-full w-full object-cover" />
      )}
    </div>
  );
}

/**
 * A product's files, one row each as Gumroad's download page lists them: a
 * type icon, the name with its type and size, and the action at the end. Every
 * link goes through the counted download endpoint, with this order's token.
 */
function FileRows({ files, token }: { files: DeliverableFile[]; token: string }) {
  if (files.length === 0) {
    return (
      <p className="px-4 py-4 text-sm text-[var(--store-fg-mute)]">
        No files attached to this product.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-[var(--store-line-soft)]">
      {files.map((f) => {
        // Links open in a new tab so the buyer keeps this page; hosted files
        // download in place.
        const link = isExternalLink(f.sizeBytes);
        const meta = link
          ? ["Link"]
          : [fileExtension(f.name), formatFileSize(f.sizeBytes)].filter(Boolean);
        return (
          <li key={f.id} className="flex flex-wrap items-center gap-4 px-4 py-3">
            {link ? (
              <Link2 size={20} className="shrink-0" aria-hidden="true" />
            ) : (
              <FileText size={20} className="shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <h4 className="font-bold break-words">{f.name}</h4>
              <p className="text-sm text-[var(--store-fg-mute)]">{meta.join(" · ")}</p>
            </div>
            <a
              href={`/api/download/${token}?file=${f.id}`}
              {...(link ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={buttonCls}
            >
              {link ? (
                <>
                  <ExternalLink size={15} /> Open
                </>
              ) : (
                <>
                  <Download size={15} /> Download
                </>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Everything one purchased product delivers, in a box of its own.
 *
 * The box is the point: two bundles in one payment ran together as one long
 * list of files, and on a phone there was no telling where the first ended.
 */
function ItemContent({ item, storeName }: { item: Item; storeName: string }) {
  const { product } = item;
  return (
    <section className="border border-[var(--store-line)]">
      <header className="flex items-center gap-4 border-b border-[var(--store-line)] px-4 py-4">
        <Thumb product={product} className="h-16 w-16" />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold break-words sm:text-xl">{product.name}</h2>
          <Link
            href="/"
            className="text-sm text-[var(--store-fg-soft)] underline-offset-2 hover:underline"
          >
            {storeName}
          </Link>
        </div>
      </header>

      {item.contents.length > 0 ? (
        // A bundle: each product it contains, with that product's own files.
        item.contents.map((included) => (
          <div
            key={included.id}
            className="border-b border-[var(--store-line)] last:border-b-0"
          >
            <div className="flex items-center gap-4 bg-[var(--store-shade)] px-4 py-3">
              <Thumb product={included} className="h-12 w-12" />
              <h3 className="min-w-0 font-bold break-words">{included.name}</h3>
            </div>
            <div className="border-t border-[var(--store-line-soft)]">
              <FileRows files={included.files} token={item.token} />
            </div>
          </div>
        ))
      ) : (
        <FileRows files={product.files} token={item.token} />
      )}

      {item.licenseKey && (
        <div className="flex flex-wrap items-center gap-4 border-t border-[var(--store-line)] px-4 py-3">
          <KeyRound size={20} className="shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h4 className="font-mono text-sm font-bold break-all">{item.licenseKey}</h4>
            <p className="text-sm text-[var(--store-fg-mute)]">License key</p>
          </div>
          <CopyButton text={item.licenseKey} className={buttonCls} />
        </div>
      )}
    </section>
  );
}

export default async function PurchasePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const dt = await prisma.downloadToken.findUnique({
    where: { token },
    include: {
      order: {
        include: {
          buyer: true,
          product: { include: { files: { orderBy: { position: "asc" } } } },
        },
      },
    },
  });
  if (!dt) notFound();

  // The seller can turn a link off from the admin (a leaked link, a
  // chargeback). The download endpoint already refuses; this says why rather
  // than listing files whose buttons all fail.
  if (dt.expiresAt && dt.expiresAt <= new Date()) {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
        <StoreHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
          <StatusCard
            label="Access"
            title="This link has been turned off"
            actions={
              <Link href="/" className={STATUS_BUTTON.primary}>
                Back to store
              </Link>
            }
          >
            Downloads from this link are no longer available. If you think
            that is a mistake, reply to your receipt email.
          </StatusCard>
        </main>
        <StoreFooter />
      </div>
    );
  }

  const { order } = dt;
  const { product } = order;
  const currency = order.currency as Currency;

  // An order bump settles as its own Order hanging off the one that carried it,
  // each with its own download token. They were bought in a single payment, so
  // they belong on a single access page — the buyer got one link, not three.
  const rootId = order.parentOrderId ?? order.id;
  const siblings = await prisma.order.findMany({
    where: {
      OR: [{ id: rootId }, { parentOrderId: rootId }],
      NOT: { id: order.id },
      status: "paid",
    },
    orderBy: [{ isUpsell: "asc" }, { createdAt: "asc" }],
    include: {
      product: { include: { files: { orderBy: { position: "asc" } } } },
      downloadTokens: { orderBy: { createdAt: "asc" }, take: 1 },
    },
  });

  const paid = [
    { order, token },
    // A sibling with no token was never fulfilled; linking to nothing is worse
    // than leaving it out, and the receipt still records the charge.
    ...siblings
      .filter((s) => s.downloadTokens.length > 0)
      .map((s) => ({ order: s, token: s.downloadTokens[0].token })),
  ];

  // Every bundle in this payment, read in one query.
  const delivered = await deliveredProducts([
    ...new Set(paid.flatMap((p) => p.order.bundleProductIds)),
  ]);
  const deliveredById = new Map(delivered.map((d) => [d.id, d]));

  const items: Item[] = paid.map((p) => ({
    orderId: p.order.id,
    token: p.token,
    amount: p.order.amount,
    licenseKey: p.order.licenseKey,
    product: p.order.product,
    contents: p.order.bundleProductIds.flatMap((id) => {
      const included = deliveredById.get(id);
      return included ? [included] : [];
    }),
  }));
  const total = items.reduce((sum, item) => sum + item.amount, 0);

  // The payment itself belongs to the order that carried it. A bump's own row
  // has its own id, but was paid for in the parent's payment.
  const root = paid.find((p) => p.order.id === rootId)?.order ?? order;
  // Recorded from Razorpay when the order settled. Free orders, and orders
  // paid before it was recorded, have none, and the row is left out.
  const paymentMethod = root.paymentMethod;
  // Razorpay's own id is what a bank or Razorpay's support asks for. Free and
  // test orders have none.
  const paymentId =
    root.provider === "razorpay" && root.providerPaymentId.startsWith("pay_")
      ? root.providerPaymentId
      : null;

  // Upsells and cross-sells marked for the purchase page, where looking at
  // something else can no longer cost the sale.
  //
  // Only the products actually bought trigger an offer: a bundle delivers its
  // contents, but an offer set on one of those contents is written for someone
  // who bought *it*, not for someone who got it as part of something bigger.
  // Everything delivered still counts as owned, so nothing the buyer now has
  // is offered back to them.
  const bought = [...new Set(items.map((i) => i.product.id))];
  const owned = [
    ...new Set(items.flatMap((i) => [i.product.id, ...i.contents.map((c) => c.id)])),
  ];
  const [existingReview, visitorCurrency, settings, offerRows] = await Promise.all([
    prisma.review.findFirst({ where: { orderId: order.id } }),
    getCurrency(),
    getSettings(),
    prisma.upsell.findMany({
      where: {
        productId: { in: bought },
        type: { in: ["upsell", "cross_sell"] },
        active: true,
        onPurchasePage: true,
        offerProduct: { published: true, id: { notIn: owned } },
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: {
        offerProduct: {
          include: {
            bundleItems: { select: { productId: true } },
            reviews: {
              where: { published: true },
              select: { rating: true, published: true },
            },
          },
        },
      },
    }),
  ]);
  // Two products in one payment can recommend the same thing; it is offered
  // once, from whichever of them comes first. Offers the seller set up on one
  // product all show, as set up.
  const offeredBy = new Map<string, string>();
  const offers = offerRows
    // An upsell still has to be a bundle that includes the product that
    // triggered it — the same rule as on the product page.
    .filter(
      (row) =>
        row.type !== "upsell" ||
        (row.offerProduct.isBundle &&
          row.offerProduct.bundleItems.some((b) => b.productId === row.productId))
    )
    .filter((row) => {
      const trigger = offeredBy.get(row.offerProductId);
      if (trigger === undefined) {
        offeredBy.set(row.offerProductId, row.productId);
        return true;
      }
      return trigger === row.productId;
    });

  return (
    <div className="flex min-h-screen flex-col bg-[var(--store-bg)] text-[var(--store-fg)]">
      <StoreHeader />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6">
        {/* One bordered card, as on the product page and the checkout: the
            receipt across the top, then what was bought with the review beside
            it, then the offers across the bottom. */}
        <article className="border border-[var(--store-line)]" aria-labelledby="purchase-title">
          <header className="px-5 py-6 sm:px-6 sm:py-8">
            <h1
              id="purchase-title"
              className="text-3xl font-extrabold tracking-tight sm:text-4xl"
            >
              Congratulations! <span aria-hidden="true">🎉</span>
            </h1>
            {/* Gumroad's own words once a purchase goes through. */}
            <p className="mt-3 text-lg font-bold sm:text-xl">Your purchase was successful!</p>
            <p className="mt-1 text-[var(--store-fg-soft)]">
              We sent a receipt to{" "}
              <span className="font-semibold text-[var(--store-fg)]">{order.buyer.email}</span>.
            </p>
            {/* The line on its own. No browser lets a page write a bookmark,
                so a button here could only ever explain the shortcut. */}
            <p className="mt-2 text-sm text-[var(--store-fg-mute)]">
              Bookmark this page. It&apos;s your permanent access link.
            </p>
            {order.subscribeOptIn && (
              <p className="mt-2 text-xs text-[var(--store-fg-mute)]">
                ✓ Subscribed for new drops, sometimes emails land in Promotions too, keep checking.
              </p>
            )}
          </header>

          <ul className="divide-y divide-[var(--store-line)] border-t border-[var(--store-line)]">
            {items.map((item) => (
              <li
                key={item.orderId}
                className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6"
              >
                <h3 className="min-w-0 font-bold break-words">{item.product.name}</h3>
                <span className="shrink-0">
                  {item.amount === 0 ? "Free" : formatMoney(item.amount, currency)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="grid grid-cols-1 gap-4 border-t border-[var(--store-line)] px-5 py-5 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-[var(--store-fg-mute)]">Order number</dt>
              <dd className="mt-0.5 font-mono break-all">{root.id}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[var(--store-fg-mute)]">Date</dt>
              <dd className="mt-0.5">{fmtDateTime(root.paidAt ?? root.createdAt)}</dd>
            </div>
            {paymentMethod && (
              <div className="min-w-0">
                <dt className="text-[var(--store-fg-mute)]">Payment method</dt>
                <dd className="mt-0.5">{paymentMethod}</dd>
              </div>
            )}
            {paymentId && (
              <div className="min-w-0">
                <dt className="text-[var(--store-fg-mute)]">Payment ID</dt>
                <dd className="mt-0.5 font-mono break-all">{paymentId}</dd>
              </div>
            )}
          </dl>

          <div className="flex items-center justify-between gap-4 border-t border-[var(--store-line)] px-5 py-5 sm:px-6">
            <span className="text-base font-bold sm:text-xl">Total</span>
            <span className="text-base font-bold sm:text-xl">
              {total === 0 ? "Free" : formatMoney(total, currency)}
            </span>
          </div>

          {/* What was bought beside the review, then the offers across the
              full width of the card underneath both - the review column is
              short, and boxing the offers into the content column alone
              wrapped a fourth card onto a line of its own for no reason. On a
              phone the single column runs content, offers, review. */}
          <div className="grid grid-cols-1 border-t border-[var(--store-line)] lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="order-1 min-w-0 lg:border-r lg:border-[var(--store-line)]">
              <div className="flex flex-col gap-4 p-4 sm:gap-5 sm:p-5">
                {items.map((item) => (
                  <ItemContent
                    key={item.orderId}
                    item={item}
                    storeName={settings.storeName}
                  />
                ))}
              </div>
            </div>

            <aside className="order-3 border-t border-[var(--store-line)] px-5 py-5 sm:px-6 lg:order-2 lg:border-t-0">
              {items.length > 1 && <p className="mb-3 font-bold break-words">{product.name}</p>}
              <ReviewForm
                token={token}
                initialRating={existingReview?.rating ?? 0}
                initialComment={existingReview?.comment ?? ""}
                alreadyReviewed={Boolean(existingReview)}
              />
            </aside>

            {offers.length > 0 && (
              <div className="order-2 lg:order-3 lg:col-span-2">
                <OfferGroups offers={offers} currency={visitorCurrency} />
              </div>
            )}
          </div>
        </article>

        <Link
          href="/"
          className="mt-6 inline-block border border-[var(--store-line)] px-4 py-2 text-sm font-semibold transition-colors hover:bg-[var(--store-fg)] hover:text-[var(--store-bg)]"
        >
          ← Back to store
        </Link>
      </main>
      <StoreFooter />
    </div>
  );
}
