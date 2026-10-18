import type { Currency } from "./constants";
import { formatMoney } from "./money";
import { getSettings } from "./settings";
import { mailConfigured, sendEmail, storeUrl } from "./mail";
import { receiptEmail } from "./email-templates";

type ReceiptEmail = {
  to: string;
  currency: Currency;
  /** One entry per Order settled by this payment (product + its order bumps). */
  items: {
    productName: string;
    amount: number;
    licenseKey: string;
    downloadUrl: string;
    /** For a bundle: the names of the products it delivers. */
    includes?: string[];
  }[];
};

// Sends the purchase receipt via Resend when configured; otherwise logs it so
// the flow stays observable in dev. Transactional — never blocks fulfilment.
export async function sendReceiptEmail(r: ReceiptEmail): Promise<void> {
  const items = r.items.map((item) => ({
    productName: item.productName,
    amountLabel: formatMoney(item.amount, r.currency),
    downloadUrl: item.downloadUrl,
    licenseKey: item.licenseKey,
    includes: item.includes,
  }));
  const totalLabel = formatMoney(
    r.items.reduce((sum, item) => sum + item.amount, 0),
    r.currency
  );
  if (!mailConfigured()) {
    for (const item of items) {
      console.log(
        `[email] Receipt → ${r.to} | ${item.productName} | ${item.amountLabel} | license ${item.licenseKey} | download ${item.downloadUrl}`
      );
    }
    return;
  }
  try {
    const settings = await getSettings();
    const tpl = receiptEmail({
      storeName: settings.storeName,
      storeUrl: storeUrl(),
      items,
      totalLabel,
    });
    await sendEmail(settings.storeName, {
      to: r.to,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      // Transactional: a receipt is never held back by the daily cap, but it
      // counts against it, so the launch budget reflects what's left.
      meta: { kind: "receipt" },
    });
  } catch (e) {
    console.error("receipt email failed", e);
  }
}
