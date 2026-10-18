import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Runs with: npx tsx prisma/seed.ts
// Set DATABASE_URL to the Supabase transaction-pooler string (port 6543).
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

// Self-contained placeholder images (inline SVG data URIs) so the demo needs
// no external network. Real products will use uploaded images later.
const PALETTE = ["#90a8ed", "#ffc900", "#ff7051", "#23a094", "#ff90e8"];
function img(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const color = PALETTE[h % PALETTE.length];
  const label = seed.replace(/[-_]/g, " ");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='600'><rect width='100%' height='100%' fill='${color}'/><text x='50%' y='50%' font-family='Arial, sans-serif' font-size='44' font-weight='bold' fill='#111' text-anchor='middle' dominant-baseline='middle'>${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

async function main() {
  // Clear in FK-safe order so re-seeding is idempotent.
  await prisma.visit.deleteMany();
  await prisma.review.deleteMany();
  await prisma.downloadToken.deleteMany();
  await prisma.order.deleteMany();
  await prisma.upsell.deleteMany();
  await prisma.productFile.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.discountCode.deleteMany();
  await prisma.product.deleteMany();
  await prisma.buyer.deleteMany();

  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      storeName: "Studio Nova",
      tagline: "Templates, presets & playbooks for people who ship.",
      bio: "Digital products handcrafted to save you weeks of work.",
      avatarUrl: img("Studio Nova"),
      currencyMode: "auto",
    },
  });

  // --- Products -----------------------------------------------------------
  const brain = await prisma.product.create({
    data: {
      slug: "second-brain-os",
      name: "Second Brain OS for Notion",
      summary: "An all-in-one Notion system to organise your work and life.",
      description:
        "The Second Brain OS is a complete Notion workspace to capture, organise, and act on everything.\n\nIncludes: task manager, notes hub, project tracker, weekly review dashboard, and 12 linked databases.\n\nLifetime access and free updates.",
      published: true,
      priceInr: 149900,
      priceUsd: 1900,
      coverImageUrl: img("brainos"),
      accentColor: "#90a8ed",
      overrideSalesCount: 1240,
      images: {
        create: [
          { url: img("brainos-1"), position: 0 },
          { url: img("brainos-2"), position: 1 },
          { url: img("brainos-3"), position: 2 },
        ],
      },
      files: {
        create: [
          { name: "Second-Brain-OS.zip", storageKey: "seed/brainos.zip", sizeBytes: 2_400_000 },
        ],
      },
    },
  });

  const handbook = await prisma.product.create({
    data: {
      slug: "indie-hackers-handbook",
      name: "The Indie Hacker's Handbook",
      summary: "150 pages on going from idea to first paying customers.",
      description:
        "A no-fluff PDF handbook covering validation, building lean, pricing, and your first 100 customers.\n\nPay what you want — grab it free or support the work.",
      published: true,
      priceInr: 79900,
      priceUsd: 900,
      payWhatYouWant: true,
      minPriceInr: 0,
      minPriceUsd: 0,
      coverImageUrl: img("handbook"),
      accentColor: "#ffc900",
      files: {
        create: [
          { name: "Indie-Hackers-Handbook.pdf", storageKey: "seed/handbook.pdf", sizeBytes: 8_100_000 },
        ],
      },
    },
  });

  const presets = await prisma.product.create({
    data: {
      slug: "golden-hour-presets",
      name: "Golden Hour — Lightroom Presets",
      summary: "20 warm, cinematic presets for portraits and travel.",
      description:
        "A pack of 20 Lightroom presets tuned for golden-hour light. Works with desktop and mobile Lightroom.",
      published: true,
      priceInr: 49900,
      priceUsd: 600,
      coverImageUrl: img("presets"),
      accentColor: "#ff7051",
      // Demonstrates the admin rating override.
      overrideRatings: true,
      overrideRatingAverage: 4.8,
      overrideRatingCount: 320,
      files: {
        create: [
          { name: "Golden-Hour-Presets.zip", storageKey: "seed/presets.zip", sizeBytes: 1_200_000 },
        ],
      },
    },
  });

  const kit = await prisma.product.create({
    data: {
      slug: "full-stack-launch-kit",
      name: "Full-Stack Launch Kit",
      summary: "The complete bundle: templates, code, and playbooks.",
      description:
        "Everything you need to launch: the Notion OS, the handbook, the preset pack, plus a Next.js starter and a launch checklist.",
      published: true,
      priceInr: 499900,
      priceUsd: 5900,
      coverImageUrl: img("launchkit"),
      accentColor: "#23a094",
      files: {
        create: [
          { name: "Launch-Kit.zip", storageKey: "seed/launchkit.zip", sizeBytes: 42_000_000 },
        ],
      },
    },
  });

  // --- Buyers + reviews ---------------------------------------------------
  const buyers = await Promise.all(
    [
      ["priya@example.com", "Priya S."],
      ["arjun@example.com", "Arjun M."],
      ["mia@example.com", "Mia L."],
      ["tom@example.com", "Tom B."],
    ].map(([email, name]) =>
      prisma.buyer.create({ data: { email, name } })
    )
  );

  await prisma.review.createMany({
    data: [
      {
        productId: brain.id,
        buyerId: buyers[0].id,
        authorName: "Priya S.",
        rating: 5,
        comment: "Replaced five separate tools. The weekly review dashboard alone is worth it.",
        featured: true,
      },
      {
        productId: brain.id,
        buyerId: buyers[1].id,
        authorName: "Arjun M.",
        rating: 4,
        comment: "Great structure. Took an afternoon to learn but paid off.",
      },
      {
        productId: handbook.id,
        buyerId: buyers[2].id,
        authorName: "Mia L.",
        rating: 5,
        comment: "Straight to the point. The pricing chapter changed how I launched.",
        featured: true,
      },
      {
        productId: handbook.id,
        buyerId: buyers[3].id,
        authorName: "Tom B.",
        rating: 5,
        comment: "Read it in one sitting. Highly recommend for first-time founders.",
      },
    ],
  });

  // --- Upsells ------------------------------------------------------------
  await prisma.upsell.createMany({
    data: [
      {
        productId: handbook.id,
        offerProductId: kit.id,
        type: "upsell",
        title: "Upgrade & save",
        description: "Get everything in one bundle",
        discountPercent: 15,
        position: 0,
      },
      {
        productId: brain.id,
        offerProductId: presets.id,
        type: "cross_sell",
        title: "Pairs well with",
        description: "Make your content look great",
        discountPercent: 0,
        position: 0,
      },
    ],
  });

  // --- A sample discount code --------------------------------------------
  await prisma.discountCode.create({
    data: { code: "LAUNCH20", type: "percent", percent: 20, active: true },
  });

  console.log("Seeded: 4 products, 4 reviews, 2 upsells, 1 discount code.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
