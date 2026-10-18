import { prisma } from "./prisma";
import { getSettings } from "./settings";
import {
  applyPercent,
  formatMoney,
  MIN_ONLINE_PAYMENT,
  startingPriceIn,
} from "./money";
import type { Currency } from "./constants";
import { productStateWord } from "./product-status";
import { plainText } from "./rich-text";
import { isR2Configured } from "./r2";
import { isRazorpayConfigured, razorpayKeyId } from "./razorpay";
import { settledBefore } from "./order-status";
import { fmtAge } from "./admin-format";
import { DAILY_CAP, mailConfigured, remainingToday, sentToday } from "./mail";

/**
 * The store health check behind the Help screen.
 *
 * Everything here is a failure that is *silent* in normal use: the storefront
 * keeps serving, nothing throws, and the first sign of trouble is a sale that
 * didn't happen or an email that never arrived. Each check therefore says what
 * breaks, not just what is unset.
 *
 * `fail` = money or delivery is affected right now. `warn` = it works but a
 * foreseeable case doesn't. `info` = worth knowing, nothing to fix.
 */
export type CheckStatus = "ok" | "warn" | "fail" | "info";

export type Check = {
  label: string;
  status: CheckStatus;
  detail: string;
  /** What to do about it. Omitted when the check passes. */
  fix?: string;
  href?: string;
  hrefLabel?: string;
};

export type CheckGroup = {
  id: string;
  title: string;
  desc: string;
  checks: Check[];
};

/** Network probes must never hang the admin page. */
const PROBE_TIMEOUT_MS = 6000;

/** Cap the names listed in one check, so a big catalogue can't flood the page. */
function nameList(names: string[], max = 6): string {
  if (names.length <= max) return names.join(", ");
  return `${names.slice(0, max).join(", ")} and ${names.length - max} more`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return n === 1 ? one : many;
}

// ---- Payments --------------------------------------------------------------

type ProbeResult = { status: CheckStatus; detail: string; fix?: string };

/**
 * Confirm the Razorpay keys actually authenticate, by making the cheapest
 * authenticated call there is. Keys that are merely *present* prove nothing:
 * a typo'd secret fails at the moment a buyer tries to pay, which is the worst
 * possible time to find out.
 */
async function probeRazorpay(): Promise<ProbeResult> {
  const auth = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
  ).toString("base64");
  try {
    const res = await fetch("https://api.razorpay.com/v1/settlements?count=1", {
      headers: { Authorization: `Basic ${auth}` },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) {
      return {
        status: "fail",
        detail: `Razorpay rejected the key pair (HTTP ${res.status}).`,
        fix: "Re-copy RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET from the Razorpay dashboard - a key from the other mode (test vs live) fails exactly like this.",
      };
    }
    if (!res.ok) {
      return {
        status: "warn",
        detail: `Razorpay answered HTTP ${res.status}. The keys may still be fine.`,
        fix: "Retry in a minute; if it persists, check the Razorpay status page.",
      };
    }
    return { status: "ok", detail: "Razorpay accepted this key pair." };
  } catch {
    return {
      status: "warn",
      detail: "Couldn't reach the Razorpay API to verify the keys.",
      fix: "Network or timeout - this says nothing about whether the keys are valid.",
    };
  }
}

async function paymentChecks(): Promise<Check[]> {
  const checks: Check[] = [];
  const configured = isRazorpayConfigured();

  if (!configured) {
    checks.push({
      label: "Razorpay keys",
      status: "fail",
      detail:
        "Not configured. Every paid checkout settles through the mock provider instead - buyers receive the product and the files without any money moving.",
      fix: "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, then redeploy.",
    });
    return checks;
  }

  const keyId = razorpayKeyId();
  const test = keyId.startsWith("rzp_test_");
  checks.push({
    label: "Razorpay keys",
    status: test ? "warn" : "ok",
    detail: test
      ? `Test keys in use (${keyId}). Real cards are never charged.`
      : `Live keys in use (${keyId}).`,
    fix: test ? "Swap in the live key pair before taking real orders." : undefined,
  });

  const probe = await probeRazorpay();
  checks.push({ label: "Razorpay credentials", ...probe });

  const hasWebhookSecret = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);
  checks.push({
    label: "Razorpay webhook",
    status: hasWebhookSecret ? "ok" : "warn",
    detail: hasWebhookSecret
      ? "Webhook secret set, so payments are fulfilled even if the buyer closes the tab."
      : "No webhook secret. Fulfilment then depends entirely on the buyer's browser returning from the payment window - close the tab at the wrong moment and a paid order is never delivered.",
    fix: hasWebhookSecret
      ? undefined
      : "Add a webhook in the Razorpay dashboard pointing at /api/webhooks/razorpay and set RAZORPAY_WEBHOOK_SECRET to its secret.",
  });

  // A webhook secret that is set proves nothing about whether Razorpay can
  // still reach us. The last delivery that verified, measured against the last
  // payment that settled, does: if payments are landing and webhooks are not,
  // fulfilment is riding entirely on the buyer's browser.
  if (hasWebhookSecret) {
    const [settings, lastPaid] = await Promise.all([
      getSettings(),
      prisma.order.findFirst({
        where: { status: "paid", provider: "razorpay" },
        orderBy: { paidAt: "desc" },
        select: { paidAt: true },
      }),
    ]);
    const last = settings.lastWebhookAt;
    const stale = Boolean(last && lastPaid?.paidAt && lastPaid.paidAt > last);
    checks.push({
      label: "Webhook traffic",
      status: !last ? (lastPaid ? "warn" : "info") : stale ? "warn" : "ok",
      detail: !last
        ? lastPaid
          ? "No webhook has ever arrived, although Razorpay payments have completed. Every delivery so far depended on the buyer's browser coming back."
          : "No webhook has arrived yet, and nothing has been paid for either, so there is nothing to read into it."
        : `Last verified webhook ${fmtAge(last)}.${
            stale
              ? " A payment has settled since then, so the endpoint may have stopped receiving."
              : ""
          }`,
      fix:
        !last || stale
          ? "Check the webhook in the Razorpay dashboard: the URL is /api/webhooks/razorpay, and the events are payment.captured, payment.failed and order.paid."
          : undefined,
    });
  }

  // Orders that never settled. Each one is a buyer who filled in their details,
  // clicked buy and then didn't come back as paid — but the store cannot tell
  // *why* on its own. Some walked away, some were declined, and some genuinely
  // paid and are sitting there undelivered because a webhook went missing.
  // Only Razorpay knows which, so this check offers the button that asks it.
  const stuck = await prisma.order.count({
    where: {
      status: "created",
      provider: "razorpay",
      parentOrderId: null,
      createdAt: { lt: settledBefore() },
    },
  });
  checks.push({
    label: "Unsettled orders",
    status: stuck > 0 ? "info" : "ok",
    detail:
      stuck > 0
        ? `${stuck} Razorpay ${plural(stuck, "order")} reached the payment window but never came back as paid. Some of these may in fact have been paid and never delivered.`
        : "No unsettled Razorpay orders.",
    fix:
      stuck > 0
        ? "Use the button below to ask Razorpay what happened to each one. Anything actually paid is delivered on the spot."
        : undefined,
    href: stuck > 0 ? "/admin/sales?status=created" : undefined,
    hrefLabel: "See abandoned checkouts",
  });

  // A paid order with no access link is a buyer who was charged and given
  // nothing. It should be impossible; that is exactly why it is worth counting.
  const undelivered = await prisma.order.count({
    where: { status: "paid", downloadTokens: { none: {} } },
  });
  checks.push({
    label: "Delivered orders",
    status: undelivered > 0 ? "fail" : "ok",
    detail:
      undelivered > 0
        ? `${undelivered} paid ${plural(undelivered, "order")} ${undelivered === 1 ? "has" : "have"} no access link, so the buyer paid and received nothing.`
        : "Every paid order has an access link.",
    fix:
      undelivered > 0
        ? "Open the order from Sales and use Check with Razorpay, which re-delivers anything it confirms as paid."
        : undefined,
    href: undelivered > 0 ? "/admin/sales" : undefined,
    hrefLabel: "Sales",
  });

  return checks;
}

// ---- Email -----------------------------------------------------------------

type ResendDomain = { name?: string; status?: string };

/** Ask Resend whether the sending domain is actually verified. */
async function probeResendDomain(fromAddr: string): Promise<ProbeResult> {
  const domain = fromAddr.split("@")[1]?.toLowerCase() ?? "";
  if (!domain) {
    return {
      status: "fail",
      detail: `MAIL_FROM_ADDR ("${fromAddr}") isn't an email address.`,
      fix: "Set it to a full address on a domain verified in Resend.",
    };
  }
  try {
    const res = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) {
      return {
        status: "fail",
        detail: `Resend rejected the API key (HTTP ${res.status}). No email is going out.`,
        fix: "Re-issue RESEND_API_KEY in the Resend dashboard.",
      };
    }
    if (!res.ok) {
      return {
        status: "warn",
        detail: `Resend answered HTTP ${res.status}; couldn't read the domain list.`,
      };
    }
    const body = (await res.json()) as { data?: ResendDomain[] };
    const domains = body.data ?? [];
    const match = domains.find((d) => d.name?.toLowerCase() === domain);
    if (!match) {
      return {
        status: "fail",
        detail: `"${domain}" isn't in this Resend account (it has ${domains.length ? nameList(domains.map((d) => d.name ?? "?")) : "no domains"}). Every send is rejected.`,
        fix: `Add ${domain} in Resend and verify its DNS records, or point MAIL_FROM_ADDR at a domain that is already there.`,
      };
    }
    if (match.status !== "verified") {
      return {
        status: "fail",
        detail: `"${domain}" is in Resend but its status is "${match.status ?? "unknown"}", not verified. Sends are rejected until it is.`,
        fix: "Finish the DNS records Resend lists for the domain, then hit Verify.",
      };
    }
    return { status: "ok", detail: `"${domain}" is verified in Resend.` };
  } catch {
    return {
      status: "warn",
      detail: "Couldn't reach Resend to check the sending domain.",
      fix: "Network or timeout - this says nothing about whether the domain is verified.",
    };
  }
}

async function emailChecks(): Promise<Check[]> {
  const checks: Check[] = [];
  const configured = mailConfigured();

  if (!configured) {
    checks.push({
      label: "Resend",
      status: "fail",
      detail:
        "Not configured. Receipts and welcome emails are written to the server log instead of being sent, so buyers never receive their download link by email.",
      fix: "Set RESEND_API_KEY and MAIL_FROM_ADDR, then redeploy.",
    });
  } else {
    checks.push({
      label: "Resend",
      status: "ok",
      detail: `Sending as ${process.env.MAIL_FROM_ADDR}.`,
    });
    checks.push({
      label: "Sending domain",
      ...(await probeResendDomain(process.env.MAIL_FROM_ADDR ?? "")),
    });
  }

  const storeUrlSet = Boolean(process.env.STORE_URL);
  checks.push({
    label: "Public store URL",
    status: storeUrlSet ? "ok" : "warn",
    detail: storeUrlSet
      ? `Email links point at ${process.env.STORE_URL}.`
      : "STORE_URL isn't set, so every download link in a receipt is built from the hard-coded fallback. If that isn't this store's real domain, buyers get a dead link.",
    fix: storeUrlSet ? undefined : "Set STORE_URL to the store's public origin.",
  });

  if (configured) {
    const [used, left] = await Promise.all([sentToday(), remainingToday()]);
    checks.push({
      label: "Daily send budget",
      status: left === 0 ? "warn" : "info",
      detail:
        left === 0
          ? `All ${DAILY_CAP} of today's sends are used. Further emails - including receipts - are held until 00:00 UTC.`
          : `${used} of ${DAILY_CAP} sent today, ${left} left. Resets at 00:00 UTC.`,
      href: "/admin/emails",
      hrefLabel: "Emails",
    });
  }

  return checks;
}

// ---- Storage ---------------------------------------------------------------

async function storageChecks(): Promise<Check[]> {
  const configured = isR2Configured();
  const checks: Check[] = [
    {
      label: "R2 uploads",
      status: configured ? "ok" : "warn",
      detail: configured
        ? "Configured, so cover images and product files upload from the admin."
        : "Not configured. Image and file uploads fail, and you can only attach products as external links.",
      fix: configured
        ? undefined
        : "Set R2_UPLOAD_ENDPOINT, R2_UPLOAD_PASSWORD and R2_PUBLIC_BASE.",
    },
  ];

  // A hosted file with no storage key can't be signed for download.
  const broken = await prisma.productFile.findMany({
    where: { storageKey: "", url: "", sizeBytes: { gt: 0 } },
    select: { name: true, product: { select: { name: true } } },
    take: 20,
  });
  if (broken.length > 0) {
    checks.push({
      label: "Broken deliverables",
      status: "fail",
      detail: `${broken.length} ${plural(broken.length, "file")} has neither a storage key nor a URL, so the download link returns nothing: ${nameList(broken.map((f) => `${f.product.name} / ${f.name}`))}.`,
      fix: "Re-upload those files from the product editor.",
      href: "/admin/products",
      hrefLabel: "Products",
    });
  }

  return checks;
}

// ---- Catalogue -------------------------------------------------------------

async function productChecks(): Promise<Check[]> {
  const products = await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      published: true,
      archived: true,
      summary: true,
      description: true,
      coverImageUrl: true,
      priceInr: true,
      priceUsd: true,
      payWhatYouWant: true,
      minPriceInr: true,
      minPriceUsd: true,
      isBundle: true,
      _count: { select: { files: true, bundleItems: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const live = products.filter((p) => p.published);
  // Hiding also unpublishes, so a hidden product would otherwise be counted -
  // and reported - as a draft, which is a different thing entirely.
  const hidden = products.filter((p) => p.archived);
  const drafts = products.length - live.length - hidden.length;

  if (products.length === 0) {
    return [
      {
        label: "Catalogue",
        status: "warn",
        detail: "No products yet.",
        fix: "Create your first product.",
        href: "/admin/products/new",
        hrefLabel: "New product",
      },
    ];
  }

  const checks: Check[] = [];

  if (live.length === 0) {
    checks.push({
      label: "Published products",
      status: "fail",
      detail: `None of your ${products.length} ${plural(products.length, "product")} ${products.length === 1 ? "is" : "are"} published, so the storefront is empty to visitors.`,
      fix: "Publish at least one product.",
      href: "/admin/products",
      hrefLabel: "Products",
    });
  } else {
    checks.push({
      label: "Published products",
      status: "ok",
      detail: `${live.length} live, ${drafts} ${plural(drafts, "draft")}${hidden.length > 0 ? `, ${hidden.length} hidden` : ""}.`,
    });
  }

  // Only live products are audited: a draft is meant to be incomplete.
  const issue = (
    label: string,
    predicate: (p: (typeof live)[number]) => boolean,
    describe: (names: string[]) => string,
    fix: string,
    status: CheckStatus = "warn"
  ) => {
    const hits = live.filter(predicate);
    checks.push(
      hits.length === 0
        ? { label, status: "ok", detail: "Nothing missing." }
        : {
            label,
            status,
            detail: describe(hits.map((p) => p.name)),
            fix,
            href: `/admin/products/${hits[0].id}`,
            hrefLabel: `Fix ${hits[0].name}`,
          }
    );
  };

  issue(
    "Cover images",
    (p) => !p.coverImageUrl,
    (names) =>
      `${names.length} live ${plural(names.length, "product")} without a cover: ${nameList(names)}. They render as a flat colour block on the store and in launch emails.`,
    "Add a cover image in the product editor."
  );

  issue(
    "Deliverables",
    // A bundle delivers its products' files instead of its own.
    (p) => (p.isBundle ? p._count.bundleItems === 0 : p._count.files === 0),
    (names) =>
      `${names.length} live ${plural(names.length, "product")} with nothing to deliver: ${nameList(names)}. A buyer completes payment and lands on an access page with nothing to download.`,
    "Attach a file or an external link to each product, and at least one product to each bundle.",
    "fail"
  );

  issue(
    "Descriptions",
    (p) => plainText(p.description).length === 0,
    (names) =>
      `${names.length} live ${plural(names.length, "product")} with an empty description: ${nameList(names)}.`,
    "Write the detail-page copy in the product editor."
  );

  issue(
    "One-line summaries",
    // An editor left untouched can still post markup, so measure the words.
    (p) => plainText(p.summary).length === 0,
    (names) =>
      `${names.length} live ${plural(names.length, "product")} with no summary: ${nameList(names)}. The store cards and launch emails have nothing to show under the title.`,
    "Add a one-line pitch in the product editor."
  );

  // Razorpay refuses anything under ₹1 / $1, and the checkout blocks the
  // payment rather than letting the gateway fail with "amount is different".
  // A product priced at 50 paise is therefore live but unbuyable.
  const tooCheap = live.filter((p) =>
    (["INR", "USD"] as Currency[]).some((c) => {
      const price = startingPriceIn(p, c);
      return price !== null && price > 0 && price < MIN_ONLINE_PAYMENT;
    })
  );
  if (tooCheap.length > 0) {
    checks.push({
      label: "Prices below the payment minimum",
      status: "fail",
      detail: `${nameList(tooCheap.map((p) => p.name))} ${tooCheap.length === 1 ? "costs" : "cost"} less than ${formatMoney(MIN_ONLINE_PAYMENT, "INR")} / ${formatMoney(MIN_ONLINE_PAYMENT, "USD")}, which is the least Razorpay will take. Checkout shows the price and then refuses the payment.`,
      fix: "Raise the price to at least the minimum, or make the product free.",
      href: `/admin/products/${tooCheap[0].id}`,
      hrefLabel: `Open ${tooCheap[0].name}`,
    });
  }

  // Blank and zero both count as free here — nothing is priced either way.
  const priceless = live.filter(
    (p) => !p.payWhatYouWant && !p.priceInr && !p.priceUsd
  );
  if (priceless.length > 0) {
    checks.push({
      label: "Zero-priced products",
      status: "info",
      detail: `${nameList(priceless.map((p) => p.name))} ${priceless.length === 1 ? "is" : "are"} priced at zero, so checkout hands them over for free.`,
      fix: "Deliberate for a lead magnet; otherwise set a price.",
      href: `/admin/products/${priceless[0].id}`,
      hrefLabel: `Open ${priceless[0].name}`,
    });
  }

  // Only one currency filled in is legitimate — the storefront quotes the one
  // that exists rather than reading as free — but it is worth saying out loud,
  // because it means some buyers are sent to a gateway in a foreign currency.
  const singleCurrency = live.filter(
    (p) =>
      (p.priceInr === null) !== (p.priceUsd === null)
  );
  if (singleCurrency.length > 0) {
    const inrOnly = singleCurrency.filter((p) => p.priceUsd === null);
    checks.push({
      label: "Priced in one currency",
      status: "info",
      detail: `${nameList(singleCurrency.map((p) => p.name))} ${singleCurrency.length === 1 ? "has" : "have"} only ${inrOnly.length === singleCurrency.length ? "an INR" : inrOnly.length === 0 ? "a USD" : "one"} price. Everyone else is quoted and charged in that currency instead of seeing it as free.`,
      fix: "Fine if deliberate; add the other price to sell in both.",
      href: `/admin/products/${singleCurrency[0].id}`,
      hrefLabel: `Open ${singleCurrency[0].name}`,
    });
  }

  return checks;
}

// ---- Storefront ------------------------------------------------------------

async function storefrontChecks(): Promise<Check[]> {
  const [settings, sections] = await Promise.all([
    getSettings(),
    prisma.section.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { position: "asc" },
    }),
  ]);

  const checks: Check[] = [];

  const empty = sections.filter((s) => s._count.products === 0);
  checks.push(
    empty.length === 0
      ? {
          label: "Sections",
          status: "ok",
          detail:
            sections.length === 0
              ? "No sections - products show in one ungrouped grid."
              : `${sections.length} ${plural(sections.length, "section")}, all with products.`,
        }
      : {
          label: "Sections",
          status: "warn",
          detail: `${empty.length === 1 ? "Section" : "Sections"} ${nameList(empty.map((s) => `"${s.title}"`))} ${empty.length === 1 ? "has" : "have"} no products, so ${empty.length === 1 ? "its heading renders" : "their headings render"} over an empty gap.`,
          fix: "Assign products to them from the product editor, or delete them.",
          href: "/admin/sections",
          hrefLabel: "Sections",
        }
  );

  const missing: string[] = [];
  if (!settings.storeName || settings.storeName === "My Store")
    missing.push("store name");
  if (!settings.tagline.trim()) missing.push("tagline");
  if (!settings.bio.trim()) missing.push("bio");
  if (!settings.avatarUrl && !settings.logoUrl) missing.push("logo or avatar");
  checks.push(
    missing.length === 0
      ? { label: "Store identity", status: "ok", detail: "Name, tagline, bio and logo are all set." }
      : {
          label: "Store identity",
          status: "warn",
          detail: `Still on defaults or blank: ${missing.join(", ")}.`,
          fix: "Fill these in on the Settings screen - they are the first thing a visitor reads.",
          href: "/admin/settings",
          hrefLabel: "Settings",
        }
  );

  // The legal pages read from Settings, so a blank field renders a page with a
  // hole in it - and a payment gateway can ask to see these.
  const contactMissing: string[] = [];
  if (!settings.contactEmail.trim()) contactMissing.push("contact email");
  if (!settings.contactAddress.trim()) contactMissing.push("contact address");
  checks.push(
    contactMissing.length === 0
      ? { label: "Contact details", status: "ok", detail: "Contact page is complete." }
      : {
          label: "Contact details",
          status: "warn",
          detail: `Missing ${contactMissing.join(" and ")}, which the Contact and refund pages render.`,
          fix: "Set them on the Settings screen.",
          href: "/admin/settings",
          hrefLabel: "Settings",
        }
  );

  const socials = [settings.twitter, settings.instagram, settings.website].filter(
    (s) => s.trim().length > 0
  );
  checks.push({
    label: "Social links",
    status: socials.length > 0 ? "ok" : "info",
    detail:
      socials.length > 0
        ? `${socials.length} ${plural(socials.length, "link")} in the header and footer.`
        : "No social or website links set.",
    href: socials.length > 0 ? undefined : "/admin/settings",
    hrefLabel: "Settings",
  });

  return checks;
}

// ---- Checkout --------------------------------------------------------------

async function checkoutChecks(): Promise<Check[]> {
  const now = new Date();
  const [codes, offers] = await Promise.all([
    prisma.discountCode.findMany({ where: { active: true } }),
    prisma.upsell.findMany({
      where: { active: true },
      include: {
        product: { select: { name: true, published: true, archived: true } },
        offerProduct: {
          select: {
            name: true,
            published: true,
            archived: true,
            isBundle: true,
            priceInr: true,
            priceUsd: true,
            payWhatYouWant: true,
            minPriceInr: true,
            minPriceUsd: true,
            bundleItems: { select: { productId: true } },
          },
        },
      },
    }),
  ]);

  const checks: Check[] = [];

  const dead = codes.filter(
    (c) =>
      (c.expiresAt != null && c.expiresAt < now) ||
      (c.maxRedemptions != null && c.timesRedeemed >= c.maxRedemptions)
  );
  checks.push(
    dead.length === 0
      ? {
          label: "Discount codes",
          status: "ok",
          detail: `${codes.length} active ${plural(codes.length, "code")}, none expired or exhausted.`,
          href: "/admin/checkout",
          hrefLabel: "Checkout",
        }
      : {
          label: "Discount codes",
          status: "warn",
          detail: `${nameList(dead.map((c) => c.code))} ${dead.length === 1 ? "is" : "are"} still marked active but expired or fully redeemed. Anyone using ${dead.length === 1 ? "it" : "them"} - including from a printed campaign - is told the code is invalid.`,
          fix: "Deactivate them, or extend the expiry / redemption cap.",
          href: "/admin/checkout",
          hrefLabel: "Checkout",
        }
  );

  // Not live covers both a draft and a deliberately hidden product: either way
  // the storefront skips the offer.
  const offline = offers.filter((o) => !o.offerProduct.published);
  const bumps = offers.filter(
    (o) => o.type === "order_bump" && o.offerProduct.published
  );
  checks.push(
    offline.length === 0
      ? {
          label: "Offers",
          status: "ok",
          detail: `${offers.length} active ${plural(offers.length, "offer")}, ${bumps.length} of them ${plural(bumps.length, "order bump")} at checkout.`,
          href: "/admin/checkout",
          hrefLabel: "Checkout",
        }
      : {
          label: "Offers",
          status: "warn",
          detail: `${offline.length} active ${plural(offline.length, "offer")} ${offline.length === 1 ? "points" : "point"} at a product that is not live (${nameList(offline.map((o) => `${o.offerProduct.name}, ${productStateWord(o.offerProduct)}`))}), so ${offline.length === 1 ? "it is" : "they are"} silently skipped.`,
          fix: "Publish or unhide the offered product, or deactivate the offer.",
          href: "/admin/checkout",
          hrefLabel: "Checkout",
        }
  );

  // Upsells and cross-sells are placed per offer. All three boxes unticked
  // means the offer exists, is active, and is shown nowhere at all.
  const placeable = offers.filter((o) => o.type !== "order_bump");
  const unplaced = placeable.filter(
    (o) => !o.onProductPage && !o.onCheckoutPage && !o.onPurchasePage
  );
  checks.push(
    unplaced.length === 0
      ? {
          label: "Offer placement",
          status: "ok",
          detail: `${placeable.length} ${plural(placeable.length, "offer")} placed on a page, ${offers.length - placeable.length} ${plural(offers.length - placeable.length, "order bump")} inside checkout.`,
        }
      : {
          label: "Offer placement",
          status: "warn",
          detail: `${unplaced.length} active ${plural(unplaced.length, "offer")} (${nameList(unplaced.map((o) => o.offerProduct.name))}) ${unplaced.length === 1 ? "has" : "have"} no page ticked, so ${unplaced.length === 1 ? "it never appears" : "they never appear"} anywhere.`,
          fix: "Tick the product page, checkout or purchase page on each of them.",
          href: "/admin/checkout",
          hrefLabel: "Checkout",
        }
  );

  // An upsell is only honoured while it offers a bundle that contains the
  // trigger product. Editing a bundle can quietly break that rule later.
  const brokenUpsells = offers.filter(
    (o) =>
      o.type === "upsell" &&
      !(
        o.offerProduct.isBundle &&
        o.offerProduct.bundleItems.some((b) => b.productId === o.productId)
      )
  );
  if (brokenUpsells.length > 0) {
    checks.push({
      label: "Upsells that are not bundles",
      status: "warn",
      detail: `${brokenUpsells.length} ${plural(brokenUpsells.length, "upsell")} (${nameList(brokenUpsells.map((o) => o.offerProduct.name))}) ${brokenUpsells.length === 1 ? "does" : "do"} not offer a bundle containing the product being bought, so ${brokenUpsells.length === 1 ? "it is" : "they are"} hidden everywhere and ${brokenUpsells.length === 1 ? "its discount is" : "their discounts are"} refused.`,
      fix: "Point them at a bundle that includes the trigger product, or make them cross-sells.",
      href: "/admin/checkout",
      hrefLabel: "Checkout",
    });
  }

  // A discount that takes the offered product under the gateway minimum makes
  // a card nobody can buy from. Order bumps are exempt: they are charged
  // inside the parent payment, so only that total has to clear the minimum.
  const unbuyable = placeable.filter(
    (o) =>
      o.discountPercent > 0 &&
      (["INR", "USD"] as Currency[]).some((c) => {
        const base = startingPriceIn(o.offerProduct, c);
        if (base === null || base <= 0) return false;
        const after = applyPercent(base, o.discountPercent);
        return after > 0 && after < MIN_ONLINE_PAYMENT;
      })
  );
  if (unbuyable.length > 0) {
    checks.push({
      label: "Offer discounts below the payment minimum",
      status: "fail",
      detail: `${nameList(unbuyable.map((o) => `${o.offerProduct.name} at ${o.discountPercent}% off`))} ${unbuyable.length === 1 ? "comes" : "come"} to less than ${formatMoney(MIN_ONLINE_PAYMENT, "INR")} / ${formatMoney(MIN_ONLINE_PAYMENT, "USD")}. The card advertises the price and its checkout then refuses the payment.`,
      fix: "Lower the discount, or raise the offered product's price.",
      href: "/admin/checkout",
      hrefLabel: "Checkout",
    });
  }

  // An offer on a trigger product nobody can open can never fire either.
  const orphaned = offers.filter((o) => !o.product.published);
  if (orphaned.length > 0) {
    checks.push({
      label: "Offer triggers",
      status: "info",
      detail: `${orphaned.length} active ${plural(orphaned.length, "offer")} ${orphaned.length === 1 ? "hangs" : "hang"} off a product that is not live (${nameList(orphaned.map((o) => `${o.product.name}, ${productStateWord(o.product)}`))}), which no buyer can reach.`,
      href: "/admin/checkout",
      hrefLabel: "Checkout",
    });
  }

  return checks;
}

// ---- Runner ----------------------------------------------------------------

export async function runStoreHealth(): Promise<CheckGroup[]> {
  const [payments, email, storage, products, storefront, checkout] =
    await Promise.all([
      paymentChecks(),
      emailChecks(),
      storageChecks(),
      productChecks(),
      storefrontChecks(),
      checkoutChecks(),
    ]);

  return [
    {
      id: "payments",
      title: "Payments",
      desc: "Whether money can actually reach you, and whether a paid order always gets delivered.",
      checks: payments,
    },
    {
      id: "email",
      title: "Email",
      desc: "Receipts carry the download link, so a broken sender is a broken delivery.",
      checks: email,
    },
    {
      id: "storage",
      title: "Files & storage",
      desc: "Where product files live and whether they can be served.",
      checks: storage,
    },
    {
      id: "catalogue",
      title: "Catalogue",
      desc: "Gaps in live products that buyers see before you do.",
      checks: products,
    },
    {
      id: "storefront",
      title: "Storefront",
      desc: "The parts of the public site that come from Settings.",
      checks: storefront,
    },
    {
      id: "checkout",
      title: "Checkout",
      desc: "Discount codes and offers that exist but can't fire.",
      checks: checkout,
    },
  ];
}

/** Counts for the summary strip at the top of the Help screen. */
export function summarise(groups: CheckGroup[]): Record<CheckStatus, number> {
  const totals: Record<CheckStatus, number> = { ok: 0, warn: 0, fail: 0, info: 0 };
  for (const group of groups) {
    for (const check of group.checks) totals[check.status] += 1;
  }
  return totals;
}
