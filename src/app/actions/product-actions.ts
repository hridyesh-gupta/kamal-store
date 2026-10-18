"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { sanitizeRichText, isBlankRichText } from "@/lib/rich-text";
import { deleteUnreferencedFiles, productFileUrls } from "@/lib/r2-cleanup";
import { eligibleBundleItems } from "@/lib/bundle-contents";
import { slugify } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function toMinor(v: FormDataEntryValue | null): number {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
/**
 * Same, but an empty box stays empty instead of collapsing to zero. The two
 * price fields are the only ones where that distinction pays: blank means "not
 * sold in this currency" (the storefront then quotes the other one), while a
 * typed 0 means free. Folding blank into 0 is what made a dollars-only product
 * read as free to every Indian visitor.
 */
function toMinorOrNull(v: FormDataEntryValue | null): number | null {
  const raw = String(v ?? "").trim();
  if (raw === "") return null;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
function toInt(v: FormDataEntryValue | null): number {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
}
function toFloat(v: FormDataEntryValue | null): number {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
}
function bool(v: FormDataEntryValue | null): boolean {
  return v === "on" || v === "true";
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = base || "product";
  let slug = root;
  let i = 1;
  // Loop until we find a slug not used by a different product.
  while (true) {
    const existing = await prisma.product.findUnique({ where: { slug } });
    if (!existing || existing.id === excludeId) return slug;
    slug = `${root}-${++i}`;
  }
}

/** Gallery image URLs come in as a JSON array from the uploader's hidden input. */
function parseGallery(formData: FormData): string[] {
  try {
    const arr = JSON.parse(String(formData.get("galleryImages") ?? "[]"));
    return Array.isArray(arr)
      ? arr.filter((u): u is string => typeof u === "string" && u.length > 0)
      : [];
  } catch {
    return [];
  }
}

type DeliverableFile = { name: string; url: string; size: number };

/** Downloadable files come in as a JSON array from the file uploader. */
function parseFiles(formData: FormData): DeliverableFile[] {
  try {
    const arr = JSON.parse(String(formData.get("productFiles") ?? "[]"));
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((f) => f && typeof f.url === "string" && f.url.length > 0)
      .map((f) => ({
        name: String(f.name || "file"),
        url: String(f.url),
        size: Number(f.size) || 0,
      }));
  } catch {
    return [];
  }
}

/** A bundle's products come in as a JSON array of ids, in the order chosen. */
function parseBundleItems(formData: FormData): string[] {
  try {
    const arr = JSON.parse(String(formData.get("bundleProductIds") ?? "[]"));
    return Array.isArray(arr)
      ? arr.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

/** HTML from the admin editor, allowlisted and normalised to "" when blank. */
function cleanRichText(raw: FormDataEntryValue | null): string {
  const html = sanitizeRichText(String(raw ?? ""));
  return isBlankRichText(html) ? "" : html;
}

function parseProduct(formData: FormData) {
  return {
    // Name stays plain text: it is the browser tab title, the line on a
    // Razorpay checkout and the subject of a receipt email, none of which can
    // render markup.
    name: String(formData.get("name") ?? "").trim() || "Untitled product",
    // Summary and description arrive as HTML from the editor. Re-sanitised
    // here rather than trusted, because the form is just a client. An editor
    // left untouched still posts `<p><br></p>`, which would render as a stray
    // blank line, so an empty one is stored as an empty string.
    summary: cleanRichText(formData.get("summary")),
    description: cleanRichText(formData.get("description")),
    coverImageUrl: String(formData.get("coverImageUrl") ?? "").trim(),
    accentColor: String(formData.get("accentColor") ?? "#FF90E8").trim(),
    flagColor: String(formData.get("flagColor") ?? "").trim(),
    sectionId: String(formData.get("sectionId") ?? "").trim() || null,
    priceInr: toMinorOrNull(formData.get("priceInr")),
    priceUsd: toMinorOrNull(formData.get("priceUsd")),
    payWhatYouWant: bool(formData.get("payWhatYouWant")),
    minPriceInr: toMinor(formData.get("minPriceInr")),
    minPriceUsd: toMinor(formData.get("minPriceUsd")),
    published: bool(formData.get("published")),
    overrideRatings: bool(formData.get("overrideRatings")),
    overrideRatingAverage: toFloat(formData.get("overrideRatingAverage")),
    overrideRatingCount: toInt(formData.get("overrideRatingCount")),
    overrideSalesCount: String(formData.get("overrideSalesCount") ?? "").trim()
      ? toInt(formData.get("overrideSalesCount"))
      : null,
  };
}

export async function createProduct(formData: FormData) {
  await requireAdmin();
  const data = parseProduct(formData);
  const gallery = parseGallery(formData);
  // Decided here and never again. See Product.isBundle.
  const isBundle = formData.get("kind") === "bundle";
  const bundleItems = isBundle
    ? await eligibleBundleItems(parseBundleItems(formData))
    : [];
  // A bundle delivers its products, never files of its own.
  const files = isBundle ? [] : parseFiles(formData);
  // An empty bundle would take payment for nothing, so it stays a draft until
  // it contains something. The editor says so after the redirect.
  const heldBack = isBundle && data.published && bundleItems.length === 0;
  const slug = await uniqueSlug(
    slugify(String(formData.get("slug") ?? "") || data.name)
  );
  const product = await prisma.product.create({
    data: {
      ...data,
      published: data.published && !heldBack,
      isBundle,
      slug,
      images: { create: gallery.map((url, i) => ({ url, position: i })) },
      files: {
        create: files.map((f, i) => ({
          name: f.name,
          url: f.url,
          sizeBytes: f.size,
          position: i,
        })),
      },
      bundleItems: {
        create: bundleItems.map((productId, i) => ({ productId, position: i })),
      },
    },
  });
  revalidatePath("/admin/products");
  revalidatePath("/");
  redirect(`/admin/products/${product.id}${heldBack ? "?empty=1" : ""}`);
}

export async function updateProduct(id: string, formData: FormData) {
  await requireAdmin();
  // Whether this is a bundle comes from the database, not the form.
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { isBundle: true },
  });
  if (!existing) redirect("/admin/products");
  const { isBundle } = existing;

  const {
    overrideSalesCount,
    overrideRatingAverage,
    overrideRatingCount,
    ...data
  } = parseProduct(formData);
  // These three move by themselves: the sales count with every sale
  // (claimOrder), the rating average and count with every buyer review
  // (submitReview). Each is written back only if its box was changed from what
  // the editor loaded, so saving an unrelated edit can't roll back what came
  // in while the page was open - or replace the unrounded average with the
  // tenth the box displays.
  const edited = (name: string) =>
    String(formData.get(name) ?? "").trim() !==
    String(formData.get(`${name}Loaded`) ?? "").trim();
  const counters = {
    ...(edited("overrideSalesCount") ? { overrideSalesCount } : {}),
    ...(edited("overrideRatingAverage") ? { overrideRatingAverage } : {}),
    ...(edited("overrideRatingCount") ? { overrideRatingCount } : {}),
  };
  const gallery = parseGallery(formData);
  const files = isBundle ? [] : parseFiles(formData);
  const bundleItems = isBundle
    ? await eligibleBundleItems(parseBundleItems(formData), id)
    : [];
  const heldBack = isBundle && data.published && bundleItems.length === 0;
  // Snapshot before the write, so what the save drops can be worked out from
  // the difference and cleaned up afterwards.
  const before = await productFileUrls(id);
  const slug = await uniqueSlug(
    slugify(String(formData.get("slug") ?? "") || data.name),
    id
  );
  // Replace the gallery, files and bundle contents wholesale with the
  // submitted lists (in order).
  await prisma.product.update({
    where: { id },
    data: {
      ...data,
      ...counters,
      published: data.published && !heldBack,
      // Saving as published un-hides, for the same reason togglePublish does.
      ...(data.published && !heldBack ? { archived: false } : {}),
      slug,
      images: {
        deleteMany: {},
        create: gallery.map((url, i) => ({ url, position: i })),
      },
      files: {
        deleteMany: {},
        create: files.map((f, i) => ({
          name: f.name,
          url: f.url,
          sizeBytes: f.size,
          position: i,
        })),
      },
      // Past buyers are unaffected: each order recorded what its bundle
      // contained when it was bought.
      ...(isBundle
        ? {
            bundleItems: {
              deleteMany: {},
              create: bundleItems.map((productId, i) => ({
                productId,
                position: i,
              })),
            },
          }
        : {}),
    },
  });
  // Anything the product held and no longer does is deleted now — but only
  // once nothing else in the store still points at it.
  await deleteUnreferencedFiles(before);

  // Every bundle this product is in shows its name, cover, price and rating.
  const inBundles = await prisma.bundleProduct.findMany({
    where: { productId: id },
    select: { bundle: { select: { slug: true } } },
  });

  revalidatePath("/admin/products");
  revalidatePath(`/l/${slug}`);
  for (const { bundle } of inBundles) revalidatePath(`/l/${bundle.slug}`);
  revalidatePath("/");
  redirect(`/admin/products/${id}?saved=1${heldBack ? "&empty=1" : ""}`);
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  // Read the file list while the rows still exist — the cascade below takes
  // the ProductImage/ProductFile rows with it, and after that there is nothing
  // left to say which objects in the bucket belonged to this product.
  const owned = await productFileUrls(id);
  // Product deletion must also clear its orders. Order.product has no cascade
  // rule (orders persist as financial records), so Postgres refuses to delete
  // any product that has sales — this is why products with test/real checkouts
  // failed while order-free samples deleted fine. Remove the product's orders
  // and their download tokens in a transaction, first detaching any upsell
  // child-orders that point back at these orders, then delete the product.
  // Images/files/reviews/upsells cascade automatically; discount/visit links
  // null out.
  await prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: { productId: id },
      select: { id: true },
    });
    if (orders.length > 0) {
      const orderIds = orders.map((o) => o.id);
      await tx.order.updateMany({
        where: { parentOrderId: { in: orderIds } },
        data: { parentOrderId: null },
      });
      await tx.downloadToken.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await tx.order.deleteMany({ where: { productId: id } });
    }
    await tx.product.delete({ where: { id } });
  });

  // The rows are gone, so anything not shared with another product is now
  // genuinely unreferenced.
  await deleteUnreferencedFiles(owned);

  revalidatePath("/admin/products");
  revalidatePath("/");
  redirect("/admin/products");
}

export async function togglePublish(id: string, published: boolean) {
  await requireAdmin();
  // Publishing un-hides. A hidden-but-live product would be invisible in the
  // admin while still on sale, which is the one state this pair must never
  // reach - see setArchived.
  await prisma.product.update({
    where: { id },
    data: published ? { published: true, archived: false } : { published: false },
  });
  revalidatePath("/admin/products");
  revalidatePath("/");
}

/**
 * Hide a product from the active list, or bring it back.
 *
 * This is the non-destructive alternative to deleteProduct. Nothing is removed:
 * the row stays, so its orders, reviews and download tokens keep pointing at a
 * product that still exists. Deleting is what tears sales history down, and
 * that cannot be undone.
 *
 * Hiding also unpublishes. Every storefront query already filters on
 * published, so that single rule is what keeps hidden products off the store -
 * no public query needs to know this field exists. Un-hiding deliberately does
 * NOT re-publish: the product comes back as a draft, so nothing silently
 * returns to sale without being asked for.
 */
export async function setArchived(id: string, archived: boolean) {
  await requireAdmin();
  await prisma.product.update({
    where: { id },
    data: archived ? { archived: true, published: false } : { archived: false },
  });
  revalidatePath("/admin/products");
  revalidatePath("/");
}
