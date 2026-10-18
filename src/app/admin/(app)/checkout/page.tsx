import Link from "next/link";
import { ChevronUp, ChevronDown, CircleAlert, CircleCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatOptionalMoney } from "@/lib/money";
import { fmtDate, istDateInputValue } from "@/lib/admin-format";
import { bumpPrice, offerTypeLabel } from "@/lib/offers";
import { Badge } from "@/components/ui/badge";
import { productStateWord } from "@/lib/product-status";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SubmitButton, IconSubmitButton } from "@/components/admin/submit-button";
import {
  PageHeader,
  FormSection,
  SectionLayout,
  EmptyState,
} from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { DiscountForm } from "@/components/admin/checkout/discount-form";
import { OfferForm } from "@/components/admin/checkout/offer-form";
import { toggleDiscount, deleteDiscount } from "@/app/actions/discount-actions";
import { toggleOffer, deleteOffer, moveOffer } from "@/app/actions/offer-actions";
import type { Currency, DiscountType, UpsellType } from "@/lib/constants";

export const metadata = { title: "Checkout" };

const NAV = [
  { id: "discounts", label: "Discount codes" },
  { id: "offers", label: "Upsells & bumps" },
];

type Tone = "ok" | "warn";

const DISCOUNT_MESSAGES: Record<string, { text: string; tone: Tone }> = {
  created: { text: "Code created. It works at checkout right away.", tone: "ok" },
  saved: { text: "Code saved.", tone: "ok" },
  deleted: { text: "Code deleted.", tone: "ok" },
  used: {
    text: "That code has already been used on real orders, so it was deactivated instead of deleted - removing it would erase why those sales were discounted.",
    tone: "warn",
  },
  code_taken: { text: "That code already exists. Pick another.", tone: "warn" },
  code_invalid: {
    text: "Codes are 2-32 characters: letters, numbers, - and _.",
    tone: "warn",
  },
  percent_range: { text: "Percentage must be between 1 and 100.", tone: "warn" },
  amount_range: { text: "Enter an amount greater than zero.", tone: "warn" },
  date_invalid: { text: "That expiry date could not be read.", tone: "warn" },
};

const OFFER_MESSAGES: Record<string, { text: string; tone: Tone }> = {
  created: { text: "Offer created.", tone: "ok" },
  saved: { text: "Offer saved.", tone: "ok" },
  deleted: { text: "Offer deleted.", tone: "ok" },
  missing: { text: "That offer no longer exists.", tone: "warn" },
  products_required: {
    text: "Pick both a trigger product and an offered product.",
    tone: "warn",
  },
  same_product: {
    text: "An offer cannot point at the product that triggers it.",
    tone: "warn",
  },
  percent_range: { text: "Discount must be between 0 and 100.", tone: "warn" },
  upsell_not_bundle: {
    text: "An upsell has to offer a bundle. Pick a bundle, or make this a cross-sell.",
    tone: "warn",
  },
  upsell_missing_product: {
    text: "That bundle doesn't include the product it upsells. Add the product to the bundle first, or make this a cross-sell.",
    tone: "warn",
  },
  placement_required: {
    text: "Tick at least one page to show this offer on.",
    tone: "warn",
  },
};

function Notice({ msg }: { msg: { text: string; tone: Tone } }) {
  const warn = msg.tone === "warn";
  return (
    <div
      className={`mb-4 flex items-start gap-2 rounded-xl border p-3 text-sm text-[var(--admin-text)] ${
        warn
          ? "border-[#ffc900] bg-[#ffc900]/10"
          : "border-[#1f9d55]/40 bg-[#1f9d55]/10"
      }`}
    >
      <span
        className={`mt-0.5 flex-shrink-0 ${warn ? "text-[#8a6d00]" : "text-[#1f9d55]"}`}
      >
        {warn ? <CircleAlert size={16} /> : <CircleCheck size={16} />}
      </span>
      <span>{msg.text}</span>
    </div>
  );
}

/** The <summary> of an inline editor, styled like an outline button. */
function EditToggle({ label }: { label: string }) {
  return (
    <summary className="inline-flex cursor-pointer list-none items-center rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-1.5 text-sm font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-hover)] [&::-webkit-details-marker]:hidden">
      {label}
    </summary>
  );
}

const dangerCls =
  "cursor-pointer rounded-xl border border-[#dc341e] px-3 py-1.5 text-sm font-semibold text-[#dc341e] hover:bg-[#dc341e]/10";
const arrowCls =
  "cursor-pointer rounded-md px-1 py-0.5 text-[var(--admin-muted)] hover:bg-[var(--admin-hover)] hover:text-[var(--admin-text)] disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent";

export default async function AdminCheckout({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; o?: string }>;
}) {
  const { d, o } = await searchParams;

  const [products, discounts, offers, bumpOrders] = await Promise.all([
    prisma.product.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        published: true,
        archived: true,
        isBundle: true,
        priceInr: true,
        priceUsd: true,
      },
    }),
    prisma.discountCode.findMany({
      orderBy: [{ active: "desc" }, { createdAt: "desc" }],
      include: {
        product: { select: { name: true } },
        _count: { select: { orders: true } },
      },
    }),
    prisma.upsell.findMany({
      // The createdAt tiebreak has to match moveOffer's, or the arrows swap a
      // different pair than the one the list shows when positions collide.
      orderBy: [
        { product: { name: "asc" } },
        { position: "asc" },
        { createdAt: "asc" },
      ],
      include: {
        product: { select: { id: true, name: true, slug: true } },
        offerProduct: {
          select: {
            id: true,
            name: true,
            slug: true,
            published: true,
            archived: true,
            priceInr: true,
            priceUsd: true,
            // The admin's bump-price preview runs the same pricing helper as
            // the checkout, so it needs the same pay-what-you-want fields —
            // without them it previewed a PWYW product as unpriced.
            payWhatYouWant: true,
            minPriceInr: true,
            minPriceUsd: true,
            // Whether an upsell still qualifies, i.e. is a bundle that
            // includes its trigger product.
            isBundle: true,
            bundleItems: { select: { productId: true } },
          },
        },
      },
    }),
    // How often each order bump has actually been taken. A bump settles as a
    // paid child order for the offered product hanging off an order for the
    // trigger product, which attributes it without storing the offer on the
    // order itself.
    prisma.order.findMany({
      where: { status: "paid", parentOrderId: { not: null } },
      select: { productId: true, parentOrder: { select: { productId: true } } },
    }),
  ]);

  const taken = new Map<string, number>();
  for (const bump of bumpOrders) {
    const parentProductId = bump.parentOrder?.productId;
    if (!parentProductId) continue;
    const key = `${parentProductId}:${bump.productId}`;
    taken.set(key, (taken.get(key) ?? 0) + 1);
  }

  const now = new Date();

  // Offers are listed under the product that triggers them, because that is how
  // a buyer meets them: one page, one checkout, one ordered list.
  const grouped = new Map<string, typeof offers>();
  for (const offer of offers) {
    const list = grouped.get(offer.productId) ?? [];
    list.push(offer);
    grouped.set(offer.productId, list);
  }

  return (
    <div>
      <PageHeader
        title="Checkout"
        subtitle="Discount codes buyers can redeem, and the offers that ride along with a purchase."
      />

      <SectionLayout nav={<SectionNav items={NAV} />}>
        <div className="flex flex-col gap-6">
          <FormSection
            id="discounts"
            title="Discount codes"
            desc="Redeemed in the Discount code box at checkout. A redemption is only counted when a payment actually completes."
          >
            {d && DISCOUNT_MESSAGES[d] && <Notice msg={DISCOUNT_MESSAGES[d]} />}

            <details className="rounded-xl border border-[var(--admin-border)] p-4">
              <EditToggle label="+ New discount code" />
              <div className="pt-4">
                <DiscountForm products={products} mode="create" />
              </div>
            </details>

            {discounts.length === 0 ? (
              <EmptyState>
                No codes yet. Anything a buyer types at checkout is rejected as
                invalid until one exists here.
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {discounts.map((c) => {
                  const expired = c.expiresAt != null && c.expiresAt < now;
                  const exhausted =
                    c.maxRedemptions != null &&
                    c.timesRedeemed >= c.maxRedemptions;
                  const value =
                    c.type === "percent"
                      ? `${c.percent}% off`
                      : `${formatMoney(c.amount, c.currency as Currency)} off`;

                  return (
                    <li
                      key={c.id}
                      className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
                    >
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <code className="rounded-lg bg-[var(--admin-hover)] px-2 py-1 font-mono text-sm font-bold text-[var(--admin-text)]">
                          {c.code}
                        </code>
                        <span className="font-semibold text-[var(--admin-text)]">
                          {value}
                        </span>
                        {c.active ? (
                          <Badge color="green">Active</Badge>
                        ) : (
                          <Badge color="white">Off</Badge>
                        )}
                        {c.active && expired && (
                          <Badge color="yellow">Expired</Badge>
                        )}
                        {c.active && exhausted && (
                          <Badge color="yellow">Fully redeemed</Badge>
                        )}

                        <div className="ml-auto flex flex-wrap items-center gap-2">
                          <form action={toggleDiscount.bind(null, c.id, !c.active)}>
                            <SubmitButton
                              variant="outline"
                              size="sm"
                              pendingLabel="Saving..."
                            >
                              {c.active ? "Deactivate" : "Activate"}
                            </SubmitButton>
                          </form>
                          <form action={deleteDiscount.bind(null, c.id)}>
                            <ConfirmButton
                              message={
                                c._count.orders > 0
                                  ? `${c.code} has been used on ${c._count.orders} order(s), so it will be deactivated rather than deleted. Continue?`
                                  : `Delete ${c.code}?`
                              }
                              pendingLabel="Deleting..."
                              className={dangerCls}
                            >
                              Delete
                            </ConfirmButton>
                          </form>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-[var(--admin-muted)]">
                        {c.product ? c.product.name : "Storewide"} ·{" "}
                        {c.timesRedeemed}/{c.maxRedemptions ?? "unlimited"}{" "}
                        redeemed ·{" "}
                        {c.expiresAt
                          ? `expires ${fmtDate(c.expiresAt)}`
                          : "no expiry"}
                        {c.type === "fixed" && ` · ${c.currency} checkouts only`}
                      </p>

                      <details className="mt-3">
                        <EditToggle label="Edit" />
                        <div className="pt-4">
                          <DiscountForm
                            products={products}
                            mode="edit"
                            id={c.id}
                            initial={{
                              code: c.code,
                              type: c.type as DiscountType,
                              percent: c.percent,
                              amount: c.amount,
                              currency: c.currency as Currency,
                              productId: c.productId,
                              maxRedemptions: c.maxRedemptions,
                              expiresAt: c.expiresAt
                                ? istDateInputValue(c.expiresAt)
                                : "",
                              active: c.active,
                            }}
                          />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </FormSection>

          <FormSection
            id="offers"
            title="Upsells, cross-sells & order bumps"
            desc="Upsells (bundles) and cross-sells show on the trigger product's page, its checkout, or the purchase page once it's paid for — ticked per offer. Order bumps are tick-boxes inside its checkout, charged in the same payment."
          >
            {o && OFFER_MESSAGES[o] && <Notice msg={OFFER_MESSAGES[o]} />}

            {products.length < 2 ? (
              <EmptyState>
                An offer pairs one product with another, so you need at least
                two.{" "}
                <Link href="/admin/products/new" className="underline">
                  Add another product
                </Link>
                .
              </EmptyState>
            ) : (
              <details className="rounded-xl border border-[var(--admin-border)] p-4">
                <EditToggle label="+ New offer" />
                <div className="pt-4">
                  <OfferForm products={products} mode="create" />
                </div>
              </details>
            )}

            {offers.length === 0 ? (
              <EmptyState>
                No offers yet. Nothing extra is shown on any product page or
                checkout.
              </EmptyState>
            ) : (
              <div className="flex flex-col gap-5">
                {[...grouped.entries()].map(([triggerId, list]) => (
                  <div key={triggerId}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
                      When buying{" "}
                      <Link
                        href={`/l/${list[0].product.slug}`}
                        className="text-[var(--admin-text)] underline"
                      >
                        {list[0].product.name}
                      </Link>
                    </p>
                    <ul className="flex flex-col gap-3">
                      {list.map((u, i) => (
                        <li
                          key={u.id}
                          className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
                        >
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <div className="flex flex-col">
                              <form action={moveOffer.bind(null, u.id, "up")}>
                                <IconSubmitButton
                                  disabled={i === 0}
                                  label="Move up"
                                  className={arrowCls}
                                >
                                  <ChevronUp size={16} />
                                </IconSubmitButton>
                              </form>
                              <form action={moveOffer.bind(null, u.id, "down")}>
                                <IconSubmitButton
                                  disabled={i === list.length - 1}
                                  label="Move down"
                                  className={arrowCls}
                                >
                                  <ChevronDown size={16} />
                                </IconSubmitButton>
                              </form>
                            </div>

                            <span className="font-semibold text-[var(--admin-text)]">
                              {u.offerProduct.name}
                            </span>
                            <Badge
                              color={u.type === "order_bump" ? "purple" : "pink"}
                            >
                              {offerTypeLabel(u.type)}
                            </Badge>
                            {u.active ? (
                              <Badge color="green">Active</Badge>
                            ) : (
                              <Badge color="white">Off</Badge>
                            )}
                            {u.type !== "order_bump" && u.onProductPage && (
                              <Badge color="white">Product page</Badge>
                            )}
                            {u.type !== "order_bump" && u.onCheckoutPage && (
                              <Badge color="white">Checkout</Badge>
                            )}
                            {u.type !== "order_bump" && u.onPurchasePage && (
                              <Badge color="white">Purchase page</Badge>
                            )}
                            {!u.offerProduct.published && (
                              <Badge color="yellow">
                                Offered product is{" "}
                                {productStateWord(u.offerProduct)} - not shown
                              </Badge>
                            )}
                            {u.type === "upsell" &&
                              !(
                                u.offerProduct.isBundle &&
                                u.offerProduct.bundleItems.some(
                                  (item) => item.productId === u.productId
                                )
                              ) && (
                                <Badge color="yellow">
                                  Not a bundle with this product in it - hidden
                                </Badge>
                              )}

                            <div className="ml-auto flex flex-wrap items-center gap-2">
                              <form
                                action={toggleOffer.bind(null, u.id, !u.active)}
                              >
                                <SubmitButton
                                  variant="outline"
                                  size="sm"
                                  pendingLabel="Saving..."
                                >
                                  {u.active ? "Deactivate" : "Activate"}
                                </SubmitButton>
                              </form>
                              <form action={deleteOffer.bind(null, u.id)}>
                                <ConfirmButton
                                  message={`Delete this offer for "${u.offerProduct.name}"?`}
                                  pendingLabel="Deleting..."
                                  className={dangerCls}
                                >
                                  Delete
                                </ConfirmButton>
                              </form>
                            </div>
                          </div>

                          <p className="mt-2 text-xs text-[var(--admin-muted)]">
                            {u.discountPercent > 0
                              ? `${u.discountPercent}% off - `
                              : "Full price - "}
                            {formatOptionalMoney(
                              bumpPrice(u.offerProduct, u.discountPercent, "INR"),
                              "INR"
                            )}{" "}
                            /{" "}
                            {formatOptionalMoney(
                              bumpPrice(u.offerProduct, u.discountPercent, "USD"),
                              "USD"
                            )}
                            {u.title ? ` · "${u.title}"` : ""}
                            {u.type === "order_bump" &&
                              (() => {
                                const n =
                                  taken.get(`${u.productId}:${u.offerProductId}`) ??
                                  0;
                                return ` · taken ${n} time${n === 1 ? "" : "s"}`;
                              })()}
                          </p>

                          <details className="mt-3">
                            <EditToggle label="Edit" />
                            <div className="pt-4">
                              <OfferForm
                                products={products}
                                mode="edit"
                                id={u.id}
                                initial={{
                                  productId: u.productId,
                                  offerProductId: u.offerProductId,
                                  type: u.type as UpsellType,
                                  title: u.title,
                                  description: u.description,
                                  discountPercent: u.discountPercent,
                                  active: u.active,
                                  onProductPage: u.onProductPage,
                                  onCheckoutPage: u.onCheckoutPage,
                                  onPurchasePage: u.onPurchasePage,
                                }}
                              />
                            </div>
                          </details>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </FormSection>
        </div>
      </SectionLayout>
    </div>
  );
}
