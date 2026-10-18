import type { PaymentProvider } from "./types";

// Dev-only provider: pretends the payment succeeded so the whole purchase →
// delivery flow works without any gateway credentials.
export const mockProvider: PaymentProvider = {
  name: "mock",
  settlesSynchronously: true,
  async createOrder(input) {
    return { providerOrderId: `mock_${input.orderId}`, requiresClientAction: false };
  },
};
