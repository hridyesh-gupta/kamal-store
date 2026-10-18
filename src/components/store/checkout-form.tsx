"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import {
  createCheckoutOrder,
  confirmCheckout,
  previewDiscount,
} from "@/app/actions/checkout-actions";
import { formatMoney, MIN_ONLINE_PAYMENT } from "@/lib/money";
import { COUNTRIES } from "@/lib/countries";
import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/constants";

// The popup of a <select> is drawn by the browser; some of them paint the
// options from these colours rather than the page's colour-scheme.
const optionStyle = {
  backgroundColor: "var(--store-bg)",
  color: "var(--store-fg)",
};

const fieldClass =
  "w-full border border-[var(--store-line-soft)] bg-transparent px-3 py-2 text-[var(--store-fg)] placeholder:text-[var(--store-fg-faint)] outline-none focus:border-[var(--store-line)]";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Said once the buyer closes Razorpay's window after it reported a failed
 * attempt — not on a plain close, where nothing was tried. Razorpay's own FAQ:
 * a debit with no successful payment "will be auto-refunded by the customer's
 * issuing bank in 7-10 working days".
 */
const PAYMENT_FAILED =
  "Your payment didn't go through. If any money left your account, your bank returns it automatically within 7–10 working days.";

// Loads the Razorpay Checkout script once and resolves when window.Razorpay
// is available.
function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    const w = window as unknown as { Razorpay?: unknown };
    if (w.Razorpay) return resolve(true);
    const existing = document.getElementById("razorpay-checkout-js");
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const s = document.createElement("script");
    s.id = "razorpay-checkout-js";
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

type RazorpayResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", handler: () => void) => void;
};

/** An order-bump add-on, priced by the server for the current currency. */
export type CheckoutBump = {
  id: string;
  title: string;
  description: string;
  discountPercent: number;
  name: string;
  coverImageUrl: string;
  accentColor: string;
  listPrice: number;
  price: number;
};

/** One row of the totals, as Gumroad's CartPriceItem lays it out. */
function PriceRow({
  title,
  price,
  large = false,
  className,
}: {
  title: React.ReactNode;
  price: React.ReactNode;
  large?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-flow-col justify-between gap-4", className)}>
      <h4
        className={cn(
          "inline-flex flex-wrap items-center gap-2",
          large ? "text-base font-bold sm:text-xl" : "text-sm sm:text-base"
        )}
      >
        {title}
      </h4>
      <div className={cn("text-base sm:text-lg", large && "font-bold")}>{price}</div>
    </div>
  );
}

/**
 * The checkout, laid out like Gumroad's: one bordered card holding the order
 * on the left — the line, any add-ons, the discount code and the totals — the
 * buyer's details with the Pay button on the right, and the upsells and
 * cross-sells across the bottom. On a phone that reads order, Pay, offers.
 *
 * Both columns share state (a code or an add-on changes the total on the Pay
 * button), which is why the whole card is this one client component; the
 * server passes the line item and the offers in already rendered.
 */
export function CheckoutForm({
  productId,
  currency,
  baseAmount,
  listAmount,
  payWhatYouWant,
  bumps,
  offerId = "",
  offerPercent = 0,
  lineItem,
  offers,
}: {
  productId: string;
  currency: Currency;
  /** What the product costs after any offer, before a discount code. */
  baseAmount: number;
  /** The same before the offer; equal to baseAmount when there is no saving line. */
  listAmount: number;
  payWhatYouWant: boolean;
  bumps: CheckoutBump[];
  /** Carried from the offer card the buyer followed. Re-validated server-side. */
  offerId?: string;
  offerPercent?: number;
  lineItem: React.ReactNode;
  /** The upsells and cross-sells ticked for checkout, or null for none. */
  offers: React.ReactNode;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [phone, setPhone] = useState("");
  // Opt-in, not pre-ticked: a marketing consent the buyer didn't actively give
  // isn't consent.
  const [subscribe, setSubscribe] = useState(false);
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<{
    ok: boolean;
    amountOff: number;
    message: string;
  } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [checking, startCheck] = useTransition();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const discountOff = applied?.ok ? applied.amountOff : 0;
  // An offer and a discount code stack, in that order: the offer is a property
  // of how the buyer got here, the code is something they typed. The server
  // applies them the same way round before charging.
  const offerOff = Math.max(0, listAmount - baseAmount);
  // A code is validated against one product, so it discounts that product only
  // — the add-ons are charged at their own (already discounted) price.
  const productTotal = Math.max(0, baseAmount - discountOff);
  const chosenBumps = bumps.filter((b) => picked.includes(b.id));
  const bumpTotal = chosenBumps.reduce((sum, b) => sum + b.price, 0);
  // Gumroad's Subtotal is everything in the cart before discounts.
  const subtotal = listAmount + bumpTotal;
  const total = productTotal + bumpTotal;
  // The server turns these away too: Razorpay can't take under ₹1.00 / $1.00.
  const belowMinimum = total > 0 && total < MIN_ONLINE_PAYMENT;

  function toggleBump(id: string) {
    setPicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );
  }

  function apply() {
    if (!code.trim()) return;
    startCheck(async () => {
      const r = await previewDiscount({
        code,
        productId,
        currency: currency.toLowerCase(),
        amount: baseAmount,
      });
      setApplied(r);
    });
  }

  function removeCode() {
    setApplied(null);
    setCode("");
  }

  async function pay() {
    setError("");
    if (!EMAIL_RE.test(email.trim())) {
      setError("A valid email is required.");
      return;
    }
    if (!name.trim()) {
      setError("Enter your full name.");
      return;
    }
    if (!country) {
      setError("Select your country.");
      return;
    }
    if (belowMinimum) return;
    setProcessing(true);
    try {
      const result = await createCheckoutOrder({
        productId,
        currency: currency.toLowerCase(),
        email,
        name,
        country,
        phone,
        offerId,
        code: applied?.ok ? code : "",
        chosenAmount: payWhatYouWant ? baseAmount : undefined,
        subscribe,
        bumpIds: picked,
      });

      if (result.kind === "error") {
        setError(result.error);
        setProcessing(false);
        return;
      }
      if (result.kind === "free" || result.kind === "mock") {
        router.push(`/purchases/${result.token}`);
        return;
      }

      // Razorpay: open the checkout modal.
      const loaded = await loadRazorpay();
      if (!loaded) {
        setError("Couldn't load the payment window. Please retry.");
        setProcessing(false);
        return;
      }
      const RazorpayCtor = (
        window as unknown as { Razorpay: new (o: unknown) => RazorpayInstance }
      ).Razorpay;
      // Razorpay shows its own failure screen with a retry button, so nothing
      // is said here until the buyer gives up on it.
      let failed = false;
      const rzp = new RazorpayCtor({
        key: result.keyId,
        order_id: result.razorpayOrderId,
        amount: result.amount,
        currency: result.currency,
        name: result.storeName,
        image: result.storeImage || undefined,
        description: result.productName,
        prefill: {
          email: result.email,
          name: result.name,
          contact: result.phone || undefined,
        },
        theme: { color: "#ff90e8" },
        handler: async (response: RazorpayResponse) => {
          const c = await confirmCheckout({
            ourOrderId: result.ourOrderId,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          if (c.ok) router.push(`/purchases/${c.token}`);
          else {
            setError(c.error);
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            if (failed) setError(PAYMENT_FAILED);
          },
        },
      });
      rzp.on("payment.failed", () => {
        failed = true;
      });
      rzp.open();
    } catch {
      setError("Something went wrong starting the payment. Please retry.");
      setProcessing(false);
    }
  }

  return (
    <article className="grid grid-cols-1 border border-[var(--store-line)] lg:grid-cols-[minmax(0,2fr)_minmax(24rem,1fr)]">
      {/* The order */}
      <div className="min-w-0 border-b border-[var(--store-line)] lg:border-b-0 lg:border-r">
        {lineItem}

        {/* Order bumps - add-ons charged in this same payment */}
        {bumps.length > 0 && (
          <section className="flex flex-col gap-2 border-t border-[var(--store-line)] px-4 py-4 sm:px-5 sm:py-5">
            {/* One heading for the group. Each offer's own title is optional and
                sits on its row, so two untitled bumps don't repeat a banner. */}
            <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--store-fg-soft)]">
              Add to your order
            </p>
            {bumps.map((b) => {
              const on = picked.includes(b.id);
              return (
                <label
                  key={b.id}
                  className={cn(
                    "flex cursor-pointer gap-3 border border-dashed p-3 transition-colors",
                    on
                      ? "border-pink bg-pink/10"
                      : "border-[var(--store-line-soft)] hover:border-[var(--store-line)]"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleBump(b.id)}
                    className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer accent-[#ff90e8]"
                  />
                  <div className="min-w-0 flex-1">
                    {b.title && (
                      <p className="text-xs font-extrabold uppercase tracking-wide text-pink">
                        {b.title}
                      </p>
                    )}
                    <p className="font-bold">{b.name}</p>
                    {b.description && (
                      <p className="text-xs text-[var(--store-fg-mute)]">{b.description}</p>
                    )}
                    <p className="mt-1 text-sm font-bold">
                      {b.discountPercent > 0 && b.listPrice > b.price && (
                        <span className="mr-1 text-[var(--store-fg-faint)] line-through">
                          {formatMoney(b.listPrice, currency)}
                        </span>
                      )}
                      {b.price === 0 ? "Free" : formatMoney(b.price, currency)}
                      {b.discountPercent > 0 && (
                        <span className="ml-1 text-green-400">−{b.discountPercent}%</span>
                      )}
                    </p>
                  </div>
                  {/* The product's square, as on its card: the cover, or its
                      colour when it has none. */}
                  <div
                    className="h-14 w-14 flex-shrink-0 self-center overflow-hidden border border-[var(--store-line-soft)]"
                    style={{ backgroundColor: b.accentColor }}
                  >
                    {b.coverImageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.coverImageUrl} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                </label>
              );
            })}
          </section>
        )}

        {/* Discount code: its own field, above the totals */}
        <section className="border-t border-[var(--store-line)] px-4 py-4 sm:px-5 sm:py-5">
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setApplied(null);
              }}
              placeholder="Discount code"
              aria-label="Discount code"
              className={cn(fieldClass, "uppercase placeholder:normal-case")}
            />
            <button
              type="button"
              onClick={apply}
              disabled={checking || !code.trim()}
              className="flex-shrink-0 border border-[var(--store-line)] px-4 text-sm font-semibold transition-colors hover:bg-[var(--store-fg)] hover:text-[var(--store-bg)] disabled:opacity-50"
            >
              {checking ? "…" : "Apply"}
            </button>
          </div>
          {applied && (
            <span
              className={cn(
                "mt-1 block text-xs font-semibold",
                applied.ok ? "text-green-400" : "text-red-400"
              )}
            >
              {applied.message}
            </span>
          )}
        </section>

        {/* Totals */}
        <section className="border-t border-[var(--store-line)]" aria-label="Order total">
          <div className="grid gap-4 px-4 py-4 sm:px-5 sm:py-5">
            <PriceRow title="Subtotal" price={formatMoney(subtotal, currency)} />
            {offerPercent > 0 && (
              <PriceRow
                className="text-green-400"
                title={`${offerPercent}% off applied`}
                price={offerOff > 0 ? `−${formatMoney(offerOff, currency)}` : null}
              />
            )}
            {discountOff > 0 && (
              <PriceRow
                className="text-green-400"
                title={
                  <>
                    Discounts
                    <button
                      type="button"
                      onClick={removeCode}
                      aria-label={`Remove discount code ${code.toUpperCase()}`}
                      className="inline-flex items-center gap-1 border border-[var(--store-line-soft)] px-2 py-0.5 text-xs font-semibold uppercase text-[var(--store-fg)] transition-colors hover:border-[var(--store-line)]"
                    >
                      {code}
                      <X size={14} />
                    </button>
                  </>
                }
                price={`−${formatMoney(discountOff, currency)}`}
              />
            )}
          </div>
          <footer className="grid gap-4 border-t border-[var(--store-line)] px-4 py-4 sm:px-5 sm:py-5">
            <PriceRow
              large
              title="Total"
              price={total === 0 ? "Free" : formatMoney(total, currency)}
            />
          </footer>
        </section>

      </div>

      {/* The buyer */}
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 sm:py-5">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Email address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@email.com"
            autoComplete="email"
            className={fieldClass}
          />
          <span className="mt-1 block text-xs text-[var(--store-fg-mute)]">
            Your download link and receipt are sent here.
          </span>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Full name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            autoComplete="name"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Country</span>
          <select
            required
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            autoComplete="country"
            className={fieldClass}
          >
            {/* The popup is drawn by the browser, and some of them paint the
                options from these colours rather than the page's scheme. */}
            <option value="" style={optionStyle}>
              Select your country
            </option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code} style={optionStyle}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Phone (optional)</span>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            autoComplete="tel"
            className={fieldClass}
          />
          <span className="mt-1 block text-xs text-[var(--store-fg-mute)]">
            Only used if we need to reach you about this order.
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={subscribe}
            onChange={(e) => setSubscribe(e.target.checked)}
            className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer accent-[#ff90e8]"
          />
          <span>
            Subscribe for exciting offers & new products. No spam!{" "}
            <span className="text-[var(--store-fg-mute)]">Unsubscribe any time.</span>
          </span>
        </label>

        {belowMinimum && !error && (
          <p className="text-sm font-semibold text-red-400">
            Online payments have to be at least{" "}
            {formatMoney(MIN_ONLINE_PAYMENT, currency)}.
          </p>
        )}
        {error && <p className="text-sm font-semibold text-red-400">{error}</p>}

        <button
          type="button"
          onClick={pay}
          disabled={processing || belowMinimum}
          className="w-full bg-pink px-6 py-3 text-lg font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {processing
            ? "Processing…"
            : total === 0
              ? "Get it - Free"
              : `Pay ${formatMoney(total, currency)}`}
        </button>

        <p className="text-center text-xs text-[var(--store-fg-faint)]">
          Secured by Razorpay.
        </p>
      </div>

      {/* The offers, below both columns */}
      {offers && <div className="min-w-0 lg:col-span-2">{offers}</div>}
    </article>
  );
}
