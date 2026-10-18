// Email templates for the mailing list. HTML uses tables + inline styles for
// broad email-client support; each returns a subject, HTML and plain-text body.

/**
 * Exported so campaign templates escape user-entered values the same way.
 *
 * Quotes are escaped too: these values land inside `href="..."`, `src="..."`
 * and `alt="..."` as well as in text, and a `"` left alone there ends the
 * attribute and lets the rest of the value write its own.
 */
export function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type Email = { subject: string; html: string; text: string };

/** One purchased thing on a receipt. A basket is one row per item. */
export type ReceiptItem = {
  productName: string;
  amountLabel: string;
  downloadUrl: string;
  licenseKey: string;
  /** For a bundle: the products it contains, listed under its name. */
  includes?: string[];
};

/**
 * The purchase receipt. An order bump is charged in the same payment as the
 * product that carried it, so one checkout can settle several items - they all
 * belong on one receipt rather than one email each, which would also burn the
 * store's daily send budget twice for a single sale.
 */
export function receiptEmail(opts: {
  storeName: string;
  storeUrl: string;
  items: ReceiptItem[];
  /** Only rendered when there is more than one item. */
  totalLabel: string;
}): Email {
  const { storeName, storeUrl, items, totalLabel } = opts;
  const multiple = items.length > 1;

  const itemRows = items
    .map((item, i) => {
      const license = item.licenseKey
        ? `<tr><td style="font-size:13px;color:#444;padding-top:6px">License key: <b>${esc(item.licenseKey)}</b></td></tr>`
        : "";
      const divider =
        i > 0
          ? `<tr><td style="padding-top:18px"><div style="border-top:1px solid #ececec"></div></td></tr>`
          : "";
      return (
        divider +
        `<tr><td style="font-size:16px;font-weight:800;color:#111${i > 0 ? ";padding-top:14px" : ""}">${esc(item.productName)}</td></tr>` +
        `<tr><td style="font-size:15px;color:#111;padding-top:2px">Paid ${esc(item.amountLabel)}</td></tr>` +
        (item.includes?.length
          ? `<tr><td style="font-size:13px;color:#444;padding-top:6px">Includes: ${esc(item.includes.join(", "))}</td></tr>`
          : "") +
        license +
        `<tr><td style="padding-top:12px"><a href="${esc(item.downloadUrl)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:6px">View & download</a></td></tr>`
      );
    })
    .join("");

  const totalRow = multiple
    ? `<tr><td style="padding-top:18px"><div style="border-top:1px solid #ececec"></div></td></tr>` +
      `<tr><td style="font-size:15px;font-weight:800;color:#111;padding-top:12px">Total paid ${esc(totalLabel)}</td></tr>`
    : "";

  const bodyRows =
    `<tr><td style="font-size:15px;line-height:1.6;color:#333;padding-bottom:12px">Thanks for your purchase! Here${multiple ? " are your permanent access links." : "'s your permanent access link."}</td></tr>` +
    itemRows +
    totalRow;
  const html =
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>` +
    `<body style="margin:0;padding:0;background:#0e0e0e;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0e0e0e;padding:28px 16px"><tr><td align="center">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden">` +
    `<tr><td style="background:#0e0e0e;padding:18px 28px"><a href="${esc(storeUrl)}" style="color:#fff;text-decoration:none;font-size:18px;font-weight:800;letter-spacing:-0.02em">${esc(storeName)}</a></td></tr>` +
    `<tr><td style="padding:28px"><h1 style="margin:0 0 14px;font-size:22px;color:#111;font-weight:800">Your receipt 🧾</h1>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${bodyRows}</table></td></tr>` +
    `<tr><td style="padding:16px 28px;background:#fafafa;border-top:1px solid #ececec"><p style="margin:0;font-size:12px;color:#9a9a9a">Keep this email as the download link is permanent. Questions? Just reply.</p></td></tr>` +
    `</table></td></tr></table></body></html>`;
  const itemText = items
    .map(
      (item) =>
        `${item.productName}\nPaid ${item.amountLabel}\n` +
        (item.includes?.length ? `Includes: ${item.includes.join(", ")}\n` : "") +
        (item.licenseKey ? `License key: ${item.licenseKey}\n` : "") +
        `Download: ${item.downloadUrl}\n`
    )
    .join("\n");

  return {
    subject: multiple
      ? `Your ${storeName} purchase (${items.length} items)`
      : `Your ${storeName} purchase: ${items[0]?.productName ?? ""}`,
    text:
      `Thanks for your purchase from ${storeName}!\n\n` +
      itemText +
      (multiple ? `\nTotal paid ${totalLabel}\n` : ""),
    html,
  };
}

/**
 * The frame every store email sits in. Exported because campaign emails (the
 * editable ones in admin) must look like the receipts and launches, not like a
 * different store.
 *
 * `footerHtml` overrides the mailing-list footer: a buyer chasing an abandoned
 * checkout never subscribed to anything, so telling them they did is both wrong
 * and the fastest way to get marked as spam.
 */
export function shell(opts: {
  storeName: string;
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  unsubscribeUrl: string;
  storeUrl: string;
  footerHtml?: string;
}): string {
  const {
    storeName,
    heading,
    bodyHtml,
    ctaLabel,
    ctaUrl,
    unsubscribeUrl,
    storeUrl,
    footerHtml,
  } = opts;
  const cta =
    ctaLabel && ctaUrl
      ? `<tr><td style="padding:8px 0 4px"><a href="${esc(ctaUrl)}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:6px">${esc(ctaLabel)}</a></td></tr>`
      : "";
  return (
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>` +
    `<body style="margin:0;padding:0;background:#0e0e0e;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0e0e0e;padding:28px 16px">` +
    `<tr><td align="center">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">` +
    // Header band
    `<tr><td style="background:#0e0e0e;padding:18px 28px">` +
    `<a href="${esc(storeUrl)}" style="color:#ffffff;text-decoration:none;font-size:18px;font-weight:800;letter-spacing:-0.02em">${esc(storeName)}</a>` +
    `</td></tr>` +
    // Body
    `<tr><td style="padding:28px">` +
    `<h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:#111111;font-weight:800;letter-spacing:-0.02em">${esc(heading)}</h1>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${bodyHtml}${cta}</table>` +
    `</td></tr>` +
    // Footer
    `<tr><td style="padding:16px 28px;background:#fafafa;border-top:1px solid #ececec">` +
    (footerHtml ??
      `<p style="margin:0;font-size:12px;line-height:1.6;color:#9a9a9a">You're receiving this because you subscribed at ${esc(storeName)}.<br>` +
        `<a href="${esc(unsubscribeUrl)}" style="color:#9a9a9a;text-decoration:underline">Unsubscribe</a></p>`) +
    `</td></tr>` +
    `</table></td></tr></table></body></html>`
  );
}

export function welcomeEmail(opts: {
  storeName: string;
  storeUrl: string;
  unsubscribeUrl: string;
}): Email {
  const { storeName, storeUrl, unsubscribeUrl } = opts;
  const bodyHtml = `<tr><td style="font-size:15px;line-height:1.65;color:#333333;padding-bottom:16px">Thanks for subscribing! You'll be the first to hear whenever a new product drops, with the details and a direct link so you can grab it if it's for you.</td></tr>`;
  return {
    subject: `You're on the list - ${storeName}`,
    html: shell({
      storeName,
      storeUrl,
      unsubscribeUrl,
      heading: "Welcome 👋",
      bodyHtml,
      ctaLabel: "Browse the store",
      ctaUrl: storeUrl,
    }),
    text:
      `Thanks for subscribing to ${storeName}!\n\n` +
      `You'll be the first to hear whenever a new product drops.\n\n` +
      `Browse the store: ${storeUrl}\n\n` +
      `Unsubscribe: ${unsubscribeUrl}`,
  };
}

export function launchEmail(opts: {
  storeName: string;
  storeUrl: string;
  unsubscribeUrl: string;
  productName: string;
  productSummary: string;
  priceLabel: string;
  productUrl: string;
  coverImageUrl: string;
  accentColor: string;
}): Email {
  const {
    storeName,
    storeUrl,
    unsubscribeUrl,
    productName,
    productSummary,
    priceLabel,
    productUrl,
    coverImageUrl,
    accentColor,
  } = opts;

  const cover = coverImageUrl
    ? `<tr><td style="padding-bottom:18px"><a href="${esc(productUrl)}"><img src="${esc(coverImageUrl)}" alt="${esc(productName)}" width="504" style="width:100%;max-width:504px;border-radius:10px;display:block;background:${esc(accentColor)}"></a></td></tr>`
    : "";
  const summary = productSummary
    ? `<tr><td style="font-size:15px;line-height:1.6;color:#444444;padding-bottom:12px">${esc(productSummary)}</td></tr>`
    : "";
  const bodyHtml =
    cover +
    `<tr><td style="font-size:18px;font-weight:800;color:#111111;padding-bottom:6px">${esc(productName)}</td></tr>` +
    summary;

  return {
    subject: `New drop: ${productName}`,
    html: shell({
      storeName,
      storeUrl,
      unsubscribeUrl,
      heading: "Just launched 🚀",
      bodyHtml,
      ctaLabel: "View & purchase",
      ctaUrl: productUrl,
    }),
    text:
      `Just launched at ${storeName}: ${productName}\n\n` +
      (productSummary ? `${productSummary}\n\n` : "") +
      `View & purchase: ${productUrl}\n\n` +
      `Unsubscribe: ${unsubscribeUrl}`,
  };
}

/**
 * The weekly summary, sent to the store owner rather than a customer.
 *
 * Deliberately not one of the editable campaign templates: it goes to one
 * person who already knows what the numbers mean, so there is nothing to tune,
 * and putting it in the customer templates list would only invite confusion
 * about who receives it.
 */
export function weeklySummaryEmail(opts: {
  storeName: string;
  storeUrl: string;
  paidCount: number;
  revenueLabel: string;
  abandonedCount: number;
  uncollectedLabel: string;
  recoveredCount: number;
  recoveredLabel: string;
  recoveryEmailsSent: number;
}): Email {
  const {
    storeName,
    storeUrl,
    paidCount,
    revenueLabel,
    abandonedCount,
    uncollectedLabel,
    recoveredCount,
    recoveredLabel,
    recoveryEmailsSent,
  } = opts;

  const row = (label: string, value: string, note?: string) =>
    `<tr><td style="padding:10px 0;border-top:1px solid #ececec">` +
    `<div style="font-size:13px;color:#777">${esc(label)}</div>` +
    `<div style="font-size:20px;font-weight:800;color:#111">${esc(value)}</div>` +
    (note
      ? `<div style="font-size:12px;color:#999;padding-top:2px">${esc(note)}</div>`
      : "") +
    `</td></tr>`;

  const bodyHtml =
    `<tr><td style="font-size:15px;line-height:1.65;color:#333;padding-bottom:8px">Here's how the last seven days went.</td></tr>` +
    row("Sales", `${paidCount}`, revenueLabel) +
    row(
      "Abandoned checkouts",
      `${abandonedCount}`,
      `${uncollectedLabel} left uncollected`
    ) +
    row(
      "Recovered",
      `${recoveredCount}`,
      `${recoveredLabel} from people who were emailed and then paid`
    ) +
    row("Recovery emails sent", `${recoveryEmailsSent}`);

  return {
    subject: `${storeName}: last week in numbers`,
    html: shell({
      storeName,
      storeUrl,
      unsubscribeUrl: storeUrl,
      heading: "Your week",
      bodyHtml,
      ctaLabel: "Open the store admin",
      ctaUrl: `${storeUrl}/admin`,
      footerHtml: `<p style="margin:0;font-size:12px;line-height:1.6;color:#9a9a9a">You're getting this because you own ${esc(storeName)}. Switch it off under Workflows.</p>`,
    }),
    text:
      `${storeName} - last seven days\n\n` +
      `Sales: ${paidCount} (${revenueLabel})\n` +
      `Abandoned checkouts: ${abandonedCount} (${uncollectedLabel} uncollected)\n` +
      `Recovered: ${recoveredCount} (${recoveredLabel})\n` +
      `Recovery emails sent: ${recoveryEmailsSent}\n\n` +
      `${storeUrl}/admin`,
  };
}
