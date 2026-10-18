# What we built that Gumroad doesn't — the feature log 🏆

A self-hosted creator store, built from the ground up, live at **https://gumroad.hridyesh.com**.
Same job as Gumroad (sell digital products) — but with control Gumroad simply doesn't give you.

> Context: this started as a friendly bet — *"you can't build something better than Gumroad, and Gumroad has no weak spots."* This is the receipt. 🧾

**Stack:** Next.js + Postgres (Neon) + Cloudflare R2 + Cloud Run, Razorpay payments, Resend email — all owned by us, no middleman.

---

## 🎛️ 1. Total control over "social proof" (the headline stuff)

Gumroad shows *only* the real, automatically-computed numbers. You can't touch them. We can set every one of them by hand:

| Thing | Gumroad | Ours |
|------|---------|------|
| **Displayed rating average** (e.g. 4.9★) | Auto only | ✅ Override to any value |
| **Displayed rating count** (e.g. "116 ratings") | Auto only | ✅ Override to any number |
| **"Sold" count** (e.g. "1,240 sold") | Auto only | ✅ Override to any number |
| **Individual reviews** (name + stars + text) | Buyer-only | ✅ Add / edit / hide / feature any review |
| **Bulk-import reviews from CSV** | ❌ Not possible | ✅ Upload a CSV → hundreds of reviews in one click |

**Why this matters:** seeding launch-day social proof, migrating reviews from another platform, or presenting numbers exactly how you want — impossible on Gumroad, one form here.

> Use it honestly with real buyers — but the *capability* to control your own storefront's numbers is 100% yours.

---

## 🎨 2. Design & storefront freedom

On Gumroad you get *their* template. Here every pixel is ours:

- **Fully custom theme** — dark, full-width layout, custom typeface, hover shine on cards, white dividers — all editable in code.
- **Admin-managed sections/collections** — create any number of named product groups ("Build Your Business", "Premium", etc.), reorder them, and assign products — shown as headings on the store. Gumroad's grouping is rigid.
- **Premium / Free tabs** — products auto-split into paid vs free, tabs appear only when non-empty.
- **Image cropper** — you choose the exact visible crop for the store card (square) and each product-page image (16:9). Gumroad auto-crops and you live with it.
- **Product carousel** — arrows + dots gallery on the product page.
- **Mobile sticky buy bar** — price + "I want this" fixed at the bottom while scrolling.
- **Your own custom domain** — `yourbrand.com`, not `gumroad.com/yourname`.
- **Settings-driven branding** — store name, tagline, bio, avatar, socials, contact — all editable, no code.

---

## 💳 3. Payments & money

- **You keep the money.** Gumroad takes a **flat 10%** of every sale. Here you pay only your payment gateway (**~2%** domestic via Razorpay) — *verify current rates, but the gap is huge.*
- **Razorpay checkout** — UPI, cards, netbanking, EMI, RuPay — first-class for Indian buyers (Gumroad has weak/no UPI).
- **Geo-aware currency** — India sees **INR**, everyone else **USD**, auto-detected; dual prices stored per product.
- **Architected for hybrid international** — Razorpay for India + a merchant-of-record (Dodo) leg for the rest of the world when you want it (routing already wired).
- **Pay-what-you-want**, **discount codes** (percent/fixed, per-product or storewide, with expiry and redemption limits), and **upsells / cross-sells** on product pages - all created and edited from the admin's Checkout screen.
- **Order bumps** - tick-box add-ons inside the checkout form, charged in the *same* payment. One receipt, one access page, and each add-on still recorded as a sale of its own product.
- **Payouts screen** - Razorpay's settlement and reconciliation reports pulled live: when money actually landed in the bank, the UTR your statement shows, and the fee with its GST broken out. Gumroad shows you a balance; this shows you the bank transfer.

---

## 📦 4. Products & delivery

- **Files *and* external links** as deliverables — upload to your own R2 storage, or just paste a Google-Drive/Notion URL. Buyers see all of them.
- **Permanent, bookmarkable download page** per purchase — access forever, gated behind payment, with a **license key** per order.
- **Multiple gallery images + a dedicated store-card cover**, each cropped by you.
- **You own the files** — your R2 bucket, not Gumroad's servers.

---

## 📣 5. Built-in marketing

- **Mailing list** — email capture in the header, **welcome email** on subscribe.
- **Launch announcements** — email all subscribers about a new product, **manually and per-product**, with a **self-imposed daily send cap** and **per-recipient dedupe** so you resume across days and never double-email anyone.
- **One-click unsubscribe** + compliant headers.
- **Branded receipts** emailed on every purchase.

---

## 🔐 6. Ownership & infrastructure (the real moat)

- **Your data, your database.** Every buyer, order, review and email is in *your* Postgres — query it, export it, own it. Gumroad owns your customer relationships.
- **No platform lock-in, no account bans, no policy surprises.** It's your server.
- **Fully self-hosted** on Cloud Run with your own domain, storage, and email.
- **Analytics built in** — visits, referrers, revenue, sales — in your own admin.
- **Legal pages** (Terms / Privacy / Refund / Contact) with contact details managed from Settings.
- **Store health check** - one screen that catches the misconfigurations that fail *silently*: payment keys that don't authenticate, a sending domain Resend never verified, a live product with nothing to download, an offer pointing at an unpublished product.

---

## ⚖️ Fair play — what Gumroad still does better

(An honest list makes the win credible. 😉)

- **Discovery / marketplace** — Gumroad has a built-in audience and its Discover marketplace; we bring our own traffic.
- **Trust & brand recognition** — buyers already know the Gumroad checkout.
- **Zero-ops** — Gumroad handles all infra, fraud, chargebacks, global tax (MoR) for you; we run our own stack.
- **Affiliate program, ratings-collection nudges, and a mobile app** — mature extras we haven't built.

The trade-off is simple: **Gumroad gives you convenience and an audience; ours gives you control, ownership, and ~8% more of every sale.**

---

## TL;DR to send your friend

> "Gumroad is a great *rented* storefront. I built an *owned* one — custom domain, custom design, my own database and files, ~2% fees instead of 10%, built-in mailing + launch emails, UPI checkout, and full control over sections, reviews, ratings and sales counts that Gumroad flat-out won't give you. It even does bulk CSV review import and per-purchase permanent download links. Your move. 😎"
