import type { Currency } from "./constants";

// Money is stored as integer MINOR units (paise / cents). These helpers convert
// and format for display. Never do math on formatted strings.

export function formatMoney(minor: number, currency: Currency): string {
  const major = minor / 100;
  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: major % 1 === 0 ? 0 : 2,
    }).format(major);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(major);
}

/**
 * The least an online payment can be, in minor units of either currency.
 * Razorpay refuses amounts under 100 subunits (₹1.00 / $1.00), so checkout
 * turns a total below this away before any order is created.
 */
export const MIN_ONLINE_PAYMENT = 100;

export function symbolFor(currency: Currency): string {
  return currency === "INR" ? "₹" : "$";
}

/**
 * A price for an admin list, where a blank currency has to look different from
 * a free one — "₹0" and "not sold in rupees" are the same pixel otherwise.
 */
export function formatOptionalMoney(
  minor: number | null,
  currency: Currency
): string {
  return minor === null ? "—" : formatMoney(minor, currency);
}

// ---- Dual-currency price resolution ----------------------------------------
//
// A product carries two prices and either may be blank. Blank (null) means "not
// priced in this currency"; 0 means "free here" and is a real, deliberate
// price. Keeping those apart is the whole point: a product the seller only
// priced in dollars used to read as ₹0 — free — to every Indian visitor.
//
// So the visitor's currency is a *preference*, not a guarantee. Every surface
// that shows or charges a price has to resolve it through resolvePrice first
// and then use the currency that comes back, which is why priceFor/minPriceFor
// no longer exist: taking the amount without the currency it belongs to is
// exactly how a dollar price ends up rendered with a rupee sign.

export type DualPriced = {
  priceInr: number | null;
  priceUsd: number | null;
};

/** The stored price for a currency, or null when the product isn't priced in it. */
function rawPrice(product: DualPriced, currency: Currency): number | null {
  return currency === "INR" ? product.priceInr : product.priceUsd;
}

export function otherCurrency(currency: Currency): Currency {
  return currency === "INR" ? "USD" : "INR";
}

export type PriceableProduct = DualPriced & {
  payWhatYouWant?: boolean;
  minPriceInr?: number;
  minPriceUsd?: number;
};

/** Everything one currency's side of a product says about what it costs. */
function sideOf(product: PriceableProduct, currency: Currency) {
  const raw = rawPrice(product, currency);
  const amount = raw ?? 0;
  const minAmount =
    (currency === "INR" ? product.minPriceInr : product.minPriceUsd) ?? 0;
  return {
    raw,
    amount,
    minAmount,
    // What a buyer can least hand over. Under pay-what-you-want that is the
    // floor and nothing else: `amount` is only a *suggestion* there, so a
    // product suggested at $50 with a $29 minimum starts at $29. Taking
    // max(amount, minAmount) instead quoted the suggestion as if it were
    // binding, which is how the price flag and the buy box ended up printing
    // two different numbers for the same product.
    starting: product.payWhatYouWant ? minAmount : amount,
  };
}

/**
 * The currency a product is actually sold in to a visitor who prefers
 * `preferred`.
 *
 * A blank price box means "not sold in this currency" and hands over to the
 * other one. A typed 0 does not: it is a deliberate free price and is honoured,
 * so "free in India, $29 everywhere else" stays expressible. When neither
 * currency says anything the product is genuinely free and keeps the visitor's
 * own currency.
 */
export function currencyFor(
  product: PriceableProduct,
  preferred: Currency
): Currency {
  const other = otherCurrency(preferred);
  const here = sideOf(product, preferred);
  const there = sideOf(product, other);
  if (here.raw !== null) return preferred;
  // Not priced here, priced there.
  if (there.raw !== null) return other;
  // Neither price box is filled in, but a pay-what-you-want floor on one side
  // still names an amount — follow it rather than calling the product free.
  if (here.starting === 0 && there.starting > 0) return other;
  return preferred;
}

export type ResolvedPrice = {
  /** Display and charge in this — not necessarily the visitor's preference. */
  currency: Currency;
  /** List / suggested price in minor units of `currency`. */
  amount: number;
  /** Pay-what-you-want floor, in the same currency. */
  minAmount: number;
  /**
   * The least a buyer can actually hand over: the floor when pay-what-you-want
   * is on, the list price otherwise. This — not `amount` — is what decides
   * whether a product is free, because a pay-what-you-want product whose price
   * box is blank but whose minimum is ₹500 costs ₹500, not nothing.
   */
  startingAmount: number;
  /** True when the product carries no price in the visitor's own currency. */
  isFallback: boolean;
  /** True when nothing is priced at all in either currency. */
  isUnpriced: boolean;
  /** True when a buyer can take it without paying. */
  isFree: boolean;
};

export function resolvePrice(
  product: PriceableProduct,
  preferred: Currency
): ResolvedPrice {
  const currency = currencyFor(product, preferred);
  const side = sideOf(product, currency);
  return {
    currency,
    amount: side.amount,
    minAmount: side.minAmount,
    startingAmount: side.starting,
    isFallback: currency !== preferred,
    isUnpriced: side.raw === null,
    isFree: side.starting === 0,
  };
}

/** Take `percent` off a minor-unit amount, never below zero. */
export function applyPercent(amount: number, percent: number): number {
  if (percent <= 0) return amount;
  return Math.max(0, Math.round(amount * (1 - percent / 100)));
}

/**
 * The amount to charge before discount codes, plus the currency to charge it
 * in. The currency is returned rather than taken on trust, so a checkout
 * request asking for a currency the product isn't priced in cannot buy it for
 * nothing.
 *
 * `offerPercent` is the upsell/cross-sell discount the buyer arrived with, and
 * it means different things for the two kinds of price:
 *
 * - Fixed price: the price itself comes down by that percentage.
 * - Pay what you want: the *minimum* comes down by that percentage, and the
 *   amount the buyer names is what they pay. A ₹501 floor with 5% off becomes
 *   a ₹475.95 floor; naming ₹600 costs ₹600, not ₹570. This is the only
 *   reading where the floor printed in the buy box, the number typed into it
 *   and the total at checkout all agree.
 *
 * Whatever the buyer names is clamped up to that floor, so no link — edited or
 * not — can buy below it.
 */
export function computeChargeBase(
  product: DualPriced & {
    payWhatYouWant: boolean;
    minPriceInr: number;
    minPriceUsd: number;
  },
  preferred: Currency,
  chosenMinor?: number,
  offerPercent = 0
): { currency: Currency; amount: number } {
  const resolved = resolvePrice(product, preferred);
  if (!product.payWhatYouWant) {
    return {
      currency: resolved.currency,
      amount: applyPercent(resolved.amount, offerPercent),
    };
  }
  const floor = applyPercent(resolved.minAmount, offerPercent);
  return {
    currency: resolved.currency,
    amount: Math.max(
      chosenMinor ?? applyPercent(resolved.amount, offerPercent),
      floor
    ),
  };
}

/**
 * The list price in one specific currency, or null when the product isn't
 * priced in it. Used where mixing currencies is not an option — an order bump
 * has to settle in the same payment as its parent order, so a bump with no
 * price in that currency is dropped rather than charged at the other one's
 * number.
 */
export function priceIn(
  product: DualPriced,
  currency: Currency
): number | null {
  return rawPrice(product, currency);
}

/**
 * The least a product can be bought for in ONE specific currency, or null when
 * it isn't sold in that currency at all.
 *
 * The pay-what-you-want-aware counterpart to `priceIn`, and what anywhere that
 * quotes a single fixed number for a product — an order bump's tick-box, an
 * offer card — has to use. `priceIn` alone reads a blank price box as "not
 * sold", which is wrong for a product that is sold, at a floor, under
 * pay-what-you-want: it silently dropped those bumps and priced those offers
 * at zero.
 *
 * Still returns null rather than falling back to the other currency: a bump
 * rides on its parent order's single payment, so quoting dollars as rupees is
 * the only alternative and that is worse than not selling it.
 */
export function startingPriceIn(
  product: PriceableProduct,
  currency: Currency
): number | null {
  const side = sideOf(product, currency);
  if (side.raw !== null) return side.starting;
  // No price box, but a pay-what-you-want floor on this side still names a
  // real amount to charge.
  if (product.payWhatYouWant && side.minAmount > 0) return side.minAmount;
  return null;
}

/**
 * A product's price in both currencies for an admin list, quoted the way the
 * storefront quotes it: the fixed price, or the pay-what-you-want minimum with
 * a "+". Reading the raw price boxes instead showed a pay-what-you-want product
 * at the suggested price it never charges, so the list couldn't tell the two
 * kinds of pricing apart. "—" where the product isn't sold in that currency.
 */
export function formatAdminPrices(product: PriceableProduct): string {
  return (["INR", "USD"] as const)
    .map((currency) => {
      const amount = startingPriceIn(product, currency);
      return amount === null
        ? formatOptionalMoney(null, currency)
        : `${formatMoney(amount, currency)}${product.payWhatYouWant ? "+" : ""}`;
    })
    .join(" / ");
}

/**
 * The headline price string shown on cards, flags and in launch emails.
 *
 * One function because there were three copies of this and they disagreed: a
 * free product read as "Free" on the product page and "₹0+" on its own card.
 * Pay-what-you-want always carries the "+" — including at zero, where "₹0+"
 * says "take it, or pay what you like" and a bare "Free" hides the choice.
 */
export function formatStartingPrice(
  resolved: ResolvedPrice,
  payWhatYouWant: boolean
): string {
  if (payWhatYouWant) {
    return `${formatMoney(resolved.startingAmount, resolved.currency)}+`;
  }
  return resolved.isFree ? "Free" : formatMoney(resolved.amount, resolved.currency);
}
