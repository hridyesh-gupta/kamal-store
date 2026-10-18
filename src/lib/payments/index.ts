import type { Currency, PaymentProviderName } from "@/lib/constants";
import type { PaymentProvider } from "./types";
import { mockProvider } from "./mock";

export type { PaymentProvider } from "./types";

// Which real gateway a currency routes to: India/INR → Razorpay, everyone
// else → Dodo (merchant of record). Used to label orders and, later, to pick
// the live provider.
export function providerNameForCurrency(currency: Currency): PaymentProviderName {
  return currency === "INR" ? "razorpay" : "dodo";
}

// Returns the active provider for a currency. Until real keys are configured we
// use the mock everywhere; when PAYMENTS_LIVE is set, this will return the
// Razorpay/Dodo implementations.
export function getProvider(_currency: Currency): PaymentProvider {
  return mockProvider;
}
