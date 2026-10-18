"use server";

import { prisma } from "@/lib/prisma";
import { computeChargeBase, formatMoney, MIN_ONLINE_PAYMENT } from "@/lib/money";
import { evaluateDiscount } from "@/lib/discounts";
import { bumpPrice } from "@/lib/offers";
import { resolveOfferDiscount } from "@/lib/offer-discount";
import { isCountryCode } from "@/lib/countries";
import { loadOrderBumps } from "@/lib/order-bumps";
import { bundleContentIds } from "@/lib/bundle-contents";
import { fulfillOrder } from "@/lib/fulfillment";
import {
  isRazorpayConfigured,
  razorpayKeyId,
  createRazorpayOrder,
  verifyPaymentSignature,
} from "@/lib/razorpay";
import { getSettings } from "@/lib/settings";
import { type Currency } from "@/lib/constants";
import { LIMITS, clientIp, hit, waitMessage } from "@/lib/rate-limit";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * The currency the buyer's browser asked for. Only ever a preference: what
 * gets charged is decided by computeChargeBase against the product's own
 * prices, because a blank price is not a zero one and a request for a currency
 * a product isn't priced in must not hand it over for free.
 */
function toCurrency(v: string): Currency {
  return v === "usd" || v === "USD" ? "USD" : "INR";
}

/** Keep a contact number roughly as typed, minus anything that isn't dialable. */
function cleanPhone(v: string | undefined): string {
  return (v ?? "")
    .replace(/[^\d+\-() ]/g, "")
    .trim()
    .slice(0, 24);
}

export type DiscountPreview = {
  ok: boolean;
  message: string;
  amountOff: number;
  total: number;
};

/** Live discount preview for the checkout form. Never mutates anything. */
export async function previewDiscount(input: {
  code: string;
  productId: string;
  currency: string;
  amount?: number;
}): Promise<DiscountPreview> {
  // Unauthenticated and it answers "is this code real?", which makes it a
  // dictionary oracle for discount codes. Cap it per IP: plenty for a buyer
  // fixing a typo, useless for grinding through a wordlist.
  const gate = hit(`discount:${await clientIp()}`, LIMITS.discountPerIp);
  if (!gate.ok) {
    return {
      ok: false,
      message: `Too many attempts. Try again in ${waitMessage(gate.retryAfter)}.`,
      amountOff: 0,
      total: 0,
    };
  }

  const product = await prisma.product.findUnique({
    where: { id: input.productId },
  });
  if (!product)
    return { ok: false, message: "Product not found", amountOff: 0, total: 0 };
  const { currency, amount: base } = computeChargeBase(
    product,
    toCurrency(input.currency),
    input.amount
  );
  const d = await evaluateDiscount(input.code, product.id, currency, base);
  return {
    ok: d.ok,
    message: d.message,
    amountOff: d.amountOff,
    total: Math.max(0, base - d.amountOff),
  };
}

export type CreateOrderResult =
  | { kind: "error"; error: string }
  | { kind: "free"; token: string }
  | { kind: "mock"; token: string }
  | {
      kind: "razorpay";
      ourOrderId: string;
      razorpayOrderId: string;
      keyId: string;
      amount: number;
      currency: Currency;
      storeName: string;
      storeImage: string;
      productName: string;
      email: string;
      name: string;
      phone: string;
    };

/**
 * Create an order and decide how it settles: free/zero → fulfilled immediately;
 * paid + Razorpay configured → return details for the browser checkout; no keys
 * → mock-settle (dev fallback). All money math is done server-side.
 */
export async function createCheckoutOrder(input: {
  productId: string;
  currency: string;
  email: string;
  name?: string;
  /** ISO 3166-1 alpha-2. Required, like the name. */
  country?: string;
  phone?: string;
  code?: string;
  chosenAmount?: number;
  subscribe?: boolean;
  /** Ids of the order bumps the buyer ticked. Re-validated and re-priced here. */
  bumpIds?: string[];
  /**
   * The upsell/cross-sell offer the buyer followed to get here. Only the id
   * crosses the wire; the percentage is read from the database below, so a
   * forged value cannot buy anything cheaply.
   */
  offerId?: string;
}): Promise<CreateOrderResult> {
  // Buyers are strangers, so this has to stay open — but each call writes a
  // Buyer and an Order row and can create a Razorpay order. The cap sits well
  // above a real buyer retrying a failed payment.
  const gate = hit(`checkout:${await clientIp()}`, LIMITS.checkoutPerIp);
  if (!gate.ok) {
    return {
      kind: "error",
      error: `Too many checkout attempts. Try again in ${waitMessage(gate.retryAfter)}.`,
    };
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { kind: "error", error: "A valid email is required." };
  // Full name is required at checkout; phone stays optional. Control characters
  // go: the first name is dropped into email subject lines, where a line break
  // is how extra headers get smuggled in.
  const name = (input.name ?? "")
    .replace(/\p{Cc}+/gu, " ")
    .trim()
    .slice(0, 120);
  if (!name) return { kind: "error", error: "Enter your full name." };
  // Country is required too, and is checked against the list the form offers
  // rather than stored as whatever arrives.
  const country = (input.country ?? "").trim().toUpperCase();
  if (!isCountryCode(country)) {
    return { kind: "error", error: "Select your country." };
  }

  const product = await prisma.product.findUnique({
    where: { id: input.productId },
  });
  if (!product || !product.published)
    return { kind: "error", error: "Product not available." };

  // The offer comes first: it is a property of the link the buyer followed,
  // and the storefront has already quoted the reduced price. For a fixed price
  // it lowers the price; under pay-what-you-want it lowers the minimum and the
  // amount the buyer named is what gets charged, clamped up to that floor — so
  // no edited link can buy below it. A typed code then applies on top, the
  // order the checkout form shows.
  const offer = await resolveOfferDiscount(input.offerId, product.id);
  const { currency, amount: base } = computeChargeBase(
    product,
    toCurrency(input.currency),
    input.chosenAmount,
    offer?.discountPercent ?? 0
  );
  let amount = base;

  let discountCodeId: string | null = null;
  if (input.code && input.code.trim()) {
    const d = await evaluateDiscount(input.code, product.id, currency, amount);
    if (d.ok) {
      amount = Math.max(0, amount - d.amountOff);
      discountCodeId = d.id;
    }
  }

  // Order bumps. The ids come from the browser, so the offers are re-read from
  // the database and re-priced here: what the buyer's form said a bump costs is
  // never what gets charged. loadOrderBumps also drops inactive offers and
  // unpublished products, so a stale tab can't buy a retired add-on.
  const wanted = new Set(input.bumpIds ?? []);
  const bumps = wanted.size
    ? (await loadOrderBumps(product.id)).filter((b) => wanted.has(b.id))
    : [];

  // A bundle is bought for what it contains, so its contents are written onto
  // the order: the buyer receives what the page showed them, whatever the
  // bundle holds later. The same goes for a bundle offered as a bump.
  const contents = await bundleContentIds([
    ...(product.isBundle ? [product.id] : []),
    ...bumps.filter((b) => b.offerProduct.isBundle).map((b) => b.offerProduct.id),
  ]);
  const productContents = contents.get(product.id) ?? [];
  if (product.isBundle && productContents.length === 0) {
    return { kind: "error", error: "Product not available." };
  }

  // A bump with no price in the order's currency is dropped, not guessed at:
  // it settles inside this one payment, so charging its dollar figure as rupees
  // is the only alternative and that is worse than not selling it. An empty
  // bundle is dropped too, having nothing to deliver.
  const bumpCharges = bumps.flatMap((b) => {
    const amount = bumpPrice(b.offerProduct, b.discountPercent, currency);
    const bundleProductIds = contents.get(b.offerProduct.id) ?? [];
    if (amount === null) return [];
    if (b.offerProduct.isBundle && bundleProductIds.length === 0) return [];
    return [
      {
        offerProductId: b.offerProduct.id,
        amount,
        bundleProductIds,
        // Which bump did it, and what it took off, so the reports can say
        // where the money came from and the order can explain its own price.
        offerId: b.id,
        discountPercent: b.discountPercent,
      },
    ];
  });
  const bumpTotal = bumpCharges.reduce((sum, b) => sum + b.amount, 0);

  // One payment covers the product and every bump, so it's the combined total
  // that decides whether this is a free order or a gateway one — a free product
  // with a paid bump still has to go through Razorpay.
  const total = amount + bumpTotal;

  // Razorpay can't take a payment under ₹1.00 / $1.00. An order below that
  // used to be created anyway: Razorpay's window then asked for the minimum
  // instead ("$1" for a $0.95 order) and refused the payment for not matching
  // the order — "Your payment amount is different from your order amount".
  // A 100% code on a bundle plus a discounted $0.95 add-on was enough to get
  // there. Checked before any row is written.
  if (total > 0 && total < MIN_ONLINE_PAYMENT) {
    return {
      kind: "error",
      error: `Online payments have to be at least ${formatMoney(MIN_ONLINE_PAYMENT, currency)}. This order comes to ${formatMoney(total, currency)}.`,
    };
  }

  const phone = cleanPhone(input.phone);
  const buyer = await prisma.buyer.upsert({
    where: { email },
    // Only overwrite with what they actually filled in, so a blank field on a
    // repeat purchase doesn't wipe details we already hold.
    update: { ...(name ? { name } : {}), ...(phone ? { phone } : {}), country },
    create: { email, name, phone, country },
  });

  const paid = total > 0;
  const useRazorpay = paid && isRazorpayConfigured();

  // The mock settles a paid order without taking any money. That is what makes
  // checkout usable in development, and on the live store it would hand every
  // product out for free the moment a Razorpay key went missing. Checked before
  // any row is written.
  if (paid && !useRazorpay && process.env.NODE_ENV === "production") {
    console.error(
      "Checkout refused: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set, and mock payments are disabled in production."
    );
    return {
      kind: "error",
      error: "Payments are unavailable right now. Please try again later.",
    };
  }
  const provider = !paid ? "free" : useRazorpay ? "razorpay" : "mock";

  const order = await prisma.order.create({
    data: {
      productId: product.id,
      buyerId: buyer.id,
      provider,
      amount,
      currency,
      status: "created",
      discountCodeId,
      subscribeOptIn: Boolean(input.subscribe),
      bundleProductIds: productContents,
      // An offer link is how this buyer got here, and at what price. Without
      // it a sale at 20% off looks like a mystery on the order screen, and no
      // report can say which offers are working.
      source: offer ? offer.type : "direct",
      offerId: offer?.id ?? null,
      offerDiscountPercent: offer?.discountPercent ?? 0,
    },
  });

  // Each bump is its own Order hanging off the parent, so it shows up in sales
  // and analytics as a sale of that product rather than as a bigger number on
  // this one. The opt-in and the discount stay on the parent.
  if (bumpCharges.length > 0) {
    await prisma.order.createMany({
      data: bumpCharges.map((b) => ({
        productId: b.offerProductId,
        buyerId: buyer.id,
        provider,
        amount: b.amount,
        currency,
        status: "created",
        isUpsell: true,
        parentOrderId: order.id,
        bundleProductIds: b.bundleProductIds,
        source: "order_bump",
        offerId: b.offerId,
        offerDiscountPercent: b.discountPercent,
      })),
    });
  }

  // Free — fulfil immediately (cascades to the bumps).
  if (!paid) {
    const token = await fulfillOrder(order.id, `free_${order.id}`);
    return { kind: "free", token };
  }

  // No gateway configured — settle with the mock so dev still works.
  if (!useRazorpay) {
    const token = await fulfillOrder(order.id, `mock_${order.id}`);
    return { kind: "mock", token };
  }

  // Razorpay — create the gateway order and hand details to the browser.
  const rzp = await createRazorpayOrder({
    amount: total,
    currency,
    receipt: order.id,
    notes: { orderId: order.id, productId: product.id },
  });
  // The bumps carry the same gateway id for reconciliation; the webhook looks
  // the parent up by `parentOrderId: null` so this stays unambiguous.
  await prisma.order.updateMany({
    where: { OR: [{ id: order.id }, { parentOrderId: order.id }] },
    data: { providerOrderId: rzp.id },
  });

  const settings = await getSettings();
  return {
    kind: "razorpay",
    ourOrderId: order.id,
    razorpayOrderId: rzp.id,
    keyId: razorpayKeyId(),
    // What the gateway actually charges: product + bumps.
    amount: total,
    currency,
    storeName: settings.storeName,
    // Logo shown in the Razorpay checkout modal (must be a public URL);
    // falls back to the store's letter avatar when blank.
    storeImage: settings.avatarUrl || settings.logoUrl || "",
    productName:
      bumpCharges.length > 0
        ? `${product.name} + ${bumpCharges.length} add-on${bumpCharges.length === 1 ? "" : "s"}`
        : product.name,
    email,
    name,
    phone,
  };
}

export type ConfirmResult =
  | { ok: true; token: string }
  | { ok: false; error: string };

/** Verify a Razorpay checkout callback and fulfil the order. */
export async function confirmCheckout(input: {
  ourOrderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<ConfirmResult> {
  const order = await prisma.order.findUnique({
    where: { id: input.ourOrderId },
  });
  // Only orders that really went to Razorpay. Free and mock orders, and a
  // Razorpay order whose gateway order was never created, have a blank
  // providerOrderId, which a blank razorpayOrderId would otherwise match.
  if (
    !order ||
    order.provider !== "razorpay" ||
    !order.providerOrderId ||
    order.providerOrderId !== input.razorpayOrderId
  ) {
    return { ok: false, error: "Order not found." };
  }
  if (
    !verifyPaymentSignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature
    )
  ) {
    return { ok: false, error: "Payment could not be verified." };
  }
  const token = await fulfillOrder(order.id, input.razorpayPaymentId);
  return { ok: true, token };
}
