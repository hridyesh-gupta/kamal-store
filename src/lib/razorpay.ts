import crypto from "node:crypto";

// Razorpay Standard Checkout server helpers. The Key ID is public (used by the
// browser checkout), the Key Secret and Webhook Secret are server-only.

const RAZORPAY_API = "https://api.razorpay.com/v1";

export function razorpayKeyId(): string {
  return process.env.RAZORPAY_KEY_ID || "";
}
function keySecret(): string {
  return process.env.RAZORPAY_KEY_SECRET || "";
}
function webhookSecret(): string {
  return process.env.RAZORPAY_WEBHOOK_SECRET || "";
}

export function isRazorpayConfigured(): boolean {
  return Boolean(razorpayKeyId() && keySecret());
}

export type RazorpayOrder = {
  id: string;
  amount: number;
  currency: string;
  status: string;
};

/** Create a Razorpay order. `amount` is in minor units (paise/cents). */
export async function createRazorpayOrder(params: {
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  const auth = Buffer.from(`${razorpayKeyId()}:${keySecret()}`).toString(
    "base64"
  );
  const res = await fetch(`${RAZORPAY_API}/orders`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amount,
      currency: params.currency,
      receipt: params.receipt.slice(0, 40),
      notes: params.notes,
    }),
  });
  if (!res.ok) {
    throw new Error(
      `Razorpay order failed (${res.status}): ${await res.text().catch(() => "")}`
    );
  }
  return (await res.json()) as RazorpayOrder;
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/**
 * Verify the checkout callback signature:
 * HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, key_secret).
 */
export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  // An HMAC keyed with an empty secret is one anybody can compute, so with no
  // secret configured nothing verifies — the same rule as the webhook.
  const secret = keySecret();
  if (!secret) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return safeEqualHex(expected, signature);
}

/** Verify a webhook payload signature (HMAC_SHA256 of the raw body). */
export function verifyWebhookSignature(
  rawBody: string,
  signature: string
): boolean {
  const secret = webhookSecret();
  if (!secret) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  return safeEqualHex(expected, signature);
}

/**
 * A payment attempt as Razorpay reports it. `status` is one of created,
 * authorized, captured, refunded or failed; only "captured" (and "refunded",
 * which was captured first) means money actually moved.
 */
export type RazorpayOrderPayment = {
  id: string;
  status: string;
  amount?: number;
  error_description?: string | null;
};

export type RazorpayPayment = {
  id: string;
  contact?: string | null;
  email?: string | null;
  /** "card", "upi", "netbanking", "wallet", "emi", ... */
  method?: string | null;
};

const METHOD_LABELS: Record<string, string> = {
  card: "Card",
  upi: "UPI",
  netbanking: "Netbanking",
  wallet: "Wallet",
  emi: "EMI",
  cardless_emi: "Cardless EMI",
  paylater: "Pay later",
  bank_transfer: "Bank transfer",
};

/** How a payment was made, in words a buyer recognises. Blank when Razorpay didn't say. */
export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return "";
  return METHOD_LABELS[method] ?? method.charAt(0).toUpperCase() + method.slice(1);
}

/**
 * Read a captured payment. Razorpay collects a phone number in its own checkout
 * window, so this fills in the contact details for buyers who skipped our
 * optional field. Never throws — a missing number is not worth failing a
 * fulfilment over.
 */
export async function fetchRazorpayPayment(
  paymentId: string
): Promise<RazorpayPayment | null> {
  if (!isRazorpayConfigured() || !paymentId) return null;
  const auth = Buffer.from(`${razorpayKeyId()}:${keySecret()}`).toString(
    "base64"
  );
  try {
    const res = await fetch(
      `${RAZORPAY_API}/payments/${encodeURIComponent(paymentId)}`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    if (!res.ok) return null;
    return (await res.json()) as RazorpayPayment;
  } catch {
    return null;
  }
}

/**
 * Every payment attempt made against one gateway order, newest first.
 *
 * This is the question our own database cannot answer. An order stuck at
 * "created" might have been paid (a webhook we missed), declined, or never
 * attempted at all, and only Razorpay knows which. Returns null — never an
 * empty array — when the call itself fails, so a network blip is never
 * mistaken for "this buyer never tried to pay".
 */
export async function fetchRazorpayOrderPayments(
  rzpOrderId: string
): Promise<RazorpayOrderPayment[] | null> {
  if (!isRazorpayConfigured() || !rzpOrderId) return null;
  const auth = Buffer.from(`${razorpayKeyId()}:${keySecret()}`).toString(
    "base64"
  );
  try {
    const res = await fetch(
      `${RAZORPAY_API}/orders/${encodeURIComponent(rzpOrderId)}/payments`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { items?: RazorpayOrderPayment[] };
    return Array.isArray(body.items) ? body.items : [];
  } catch {
    return null;
  }
}
