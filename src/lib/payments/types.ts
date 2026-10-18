import type { Currency, PaymentProviderName } from "@/lib/constants";

export type CreateOrderInput = {
  orderId: string;
  amount: number; // minor units
  currency: Currency;
  productName: string;
  buyerEmail: string;
};

export type CreateOrderResult = {
  providerOrderId: string;
  // Real gateways (Razorpay/Dodo) need a client-side step (open widget / hosted
  // page) before the payment is confirmed via webhook. The mock provider
  // settles server-side immediately, so this is false for it.
  requiresClientAction: boolean;
};

// A payment provider abstracts a gateway. Razorpay (India) and Dodo (MoR,
// international) implement this later; the checkout code only depends on this
// interface, so adding them is additive.
export interface PaymentProvider {
  name: PaymentProviderName;
  /** Whether this provider settles synchronously in dev (mock) vs via webhook. */
  settlesSynchronously: boolean;
  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
}
