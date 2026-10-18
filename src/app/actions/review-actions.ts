"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth";
import { LIMITS, clientIp, hit, waitMessage } from "@/lib/rate-limit";
import { deleteUnreferencedFiles } from "@/lib/r2-cleanup";

const clampRating = (v: FormDataEntryValue | null) => {
  const n = parseInt(String(v ?? ""), 10);
  return Math.min(5, Math.max(1, Number.isFinite(n) ? n : 0));
};
const bool = (v: FormDataEntryValue | null) => v === "on" || v === "true";

/** Reviewer photos are optional; only http(s) URLs are stored. */
const avatar = (v: FormDataEntryValue | null) => {
  const url = String(v ?? "").trim();
  return /^https?:\/\//i.test(url) ? url.slice(0, 500) : "";
};

async function revalidateForProduct(productId: string) {
  const p = await prisma.product.findUnique({
    where: { id: productId },
    select: { slug: true },
  });
  if (p) revalidatePath(`/l/${p.slug}`);
  revalidatePath(`/admin/products/${productId}`);
  revalidatePath("/");
}

// ---- Buyer-submitted review (from the purchase/delivery page) --------------

export type ReviewState = { error?: string; ok?: boolean };

export async function submitReview(
  _prev: ReviewState,
  formData: FormData
): Promise<ReviewState> {
  const token = String(formData.get("token") ?? "");
  const rating = clampRating(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "")
    .trim()
    .slice(0, 2000);
  if (rating < 1) return { error: "Please choose a star rating." };

  // Gated by a download token already, but the token is reusable and each call
  // is a DB write, so cap the rewrite rate per IP.
  const gate = hit(`review:${await clientIp()}`, LIMITS.reviewPerIp);
  if (!gate.ok) {
    return { error: `Too many attempts. Try again in ${waitMessage(gate.retryAfter)}.` };
  }

  const dt = await prisma.downloadToken.findUnique({
    where: { token },
    include: { order: { include: { buyer: true, product: true } } },
  });
  if (!dt || dt.order.status !== "paid") {
    return { error: "Purchase not found." };
  }
  const { order } = dt;

  // One review per purchase: update if the buyer already left one.
  const existing = await prisma.review.findFirst({
    where: { orderId: order.id },
  });
  await prisma.$transaction(async (tx) => {
    if (existing) {
      await tx.review.update({
        where: { id: existing.id },
        data: { rating, comment },
      });
      // A review the admin has hidden no longer counts towards anything.
      if (existing.published && existing.rating !== rating) {
        await shiftOverriddenRating(tx, order.productId, rating - existing.rating);
      }
    } else {
      await tx.review.create({
        data: {
          productId: order.productId,
          buyerId: order.buyerId,
          orderId: order.id,
          authorName: order.buyer.name || "Anonymous",
          rating,
          comment,
          published: true,
          isAdminManaged: false,
        },
      });
      await addToOverriddenRating(tx, order.productId, rating);
    }
  });
  await revalidateForProduct(order.productId);
  return { ok: true };
}

// ---- Keeping an overridden rating moving ----------------------------------
//
// With "Override the displayed rating" on, the storefront shows the admin's
// average and count rather than aggregating reviews, so on its own a buyer's
// new review would change nothing a visitor sees. Instead each buyer rating is
// folded into those numbers the way it would move a real average: a new review
// adds one to the count, an edited one shifts the average by the difference.
// The admin's product editor reads the same columns, so it shows the new
// figures too.
//
// Buyer reviews only. Reviews the admin adds or imports sit next to numbers
// the admin set by hand, so they leave the override alone, and so does hiding
// or deleting a review.
//
// Each is one UPDATE computed from the row's own current values, so two buyers
// reviewing at the same moment can't overwrite each other. The average is kept
// unrounded (it is rounded for display) so repeated folds don't drift.

type Tx = Prisma.TransactionClient;

function addToOverriddenRating(tx: Tx, productId: string, rating: number) {
  return tx.$executeRaw`
    UPDATE "Product"
    SET "overrideRatingAverage" =
          ("overrideRatingAverage" * "overrideRatingCount" + ${rating}::float8)
          / ("overrideRatingCount" + 1),
        "overrideRatingCount" = "overrideRatingCount" + 1
    WHERE "id" = ${productId} AND "overrideRatings" = true`;
}

function shiftOverriddenRating(tx: Tx, productId: string, delta: number) {
  return tx.$executeRaw`
    UPDATE "Product"
    SET "overrideRatingAverage" = LEAST(5, GREATEST(0,
          "overrideRatingAverage" + ${delta}::float8 / "overrideRatingCount"))
    WHERE "id" = ${productId}
      AND "overrideRatings" = true
      AND "overrideRatingCount" > 0`;
}

// ---- Admin review management (edit the words / add / hide / feature) -------

export async function adminAddReview(productId: string, formData: FormData) {
  await requireAdmin();
  await prisma.review.create({
    data: {
      productId,
      authorName:
        String(formData.get("authorName") ?? "").trim() || "Anonymous",
      rating: clampRating(formData.get("rating")),
      comment: String(formData.get("comment") ?? "").trim(),
      avatarUrl: avatar(formData.get("avatarUrl")),
      verified: bool(formData.get("verified")),
      published: bool(formData.get("published")),
      featured: bool(formData.get("featured")),
      isAdminManaged: true,
    },
  });
  await revalidateForProduct(productId);
}

export async function adminUpdateReview(reviewId: string, formData: FormData) {
  await requireAdmin();
  // A replaced or cleared reviewer photo leaves its old file behind unless the
  // previous value is captured before the write.
  const previous = await prisma.review.findUnique({
    where: { id: reviewId },
    select: { avatarUrl: true },
  });
  const review = await prisma.review.update({
    where: { id: reviewId },
    data: {
      authorName:
        String(formData.get("authorName") ?? "").trim() || "Anonymous",
      rating: clampRating(formData.get("rating")),
      comment: String(formData.get("comment") ?? "").trim(),
      avatarUrl: avatar(formData.get("avatarUrl")),
      verified: bool(formData.get("verified")),
      published: bool(formData.get("published")),
      featured: bool(formData.get("featured")),
    },
  });
  await deleteUnreferencedFiles([previous?.avatarUrl]);
  await revalidateForProduct(review.productId);
}

export async function adminDeleteReview(reviewId: string) {
  await requireAdmin();
  const review = await prisma.review.delete({ where: { id: reviewId } });
  await deleteUnreferencedFiles([review.avatarUrl]);
  await revalidateForProduct(review.productId);
}

// ---- Bulk import reviews from a CSV --------------------------------------

/** Minimal RFC-4180-ish CSV parser (handles quoted fields, commas, newlines). */
function parseCsv(text: string): string[][] {
  const s = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Map a header row to column indices; -1 when a column isn't found. */
function headerIndices(headers: string[]) {
  const idx = { name: -1, rating: -1, comment: -1, avatar: -1, verified: -1 };
  headers.forEach((h, i) => {
    const k = h.trim().toLowerCase();
    if (["name", "author", "reviewer", "customer", "author name", "full name"].includes(k))
      idx.name = i;
    else if (["rating", "ratings", "stars", "star", "score"].includes(k))
      idx.rating = i;
    else if (
      ["comment", "comments", "review", "review text", "text", "message", "feedback"].includes(k)
    )
      idx.comment = i;
    else if (["avatar", "photo", "image", "picture", "avatar url", "image url"].includes(k))
      idx.avatar = i;
    else if (["verified", "verified purchase", "is verified"].includes(k))
      idx.verified = i;
  });
  return idx;
}

/** Spreadsheets spell "true" a dozen ways; accept the common ones. */
function csvBool(raw: string | undefined) {
  const v = (raw ?? "").trim().toLowerCase();
  return ["yes", "y", "true", "1", "verified"].includes(v);
}

/**
 * Bulk-create reviews for a product from an uploaded CSV. Recognises a header
 * row (name / rating / comment, with common aliases); otherwise assumes the
 * column order name, rating, comment. Rows without a valid 1–5 rating are
 * skipped. Imported reviews are admin-managed and published.
 */
export async function importReviews(productId: string, formData: FormData) {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`/admin/products/${productId}?imported=0#reviews`);
  }

  const rows = parseCsv(await (file as File).text());
  if (rows.length === 0) {
    redirect(`/admin/products/${productId}?imported=0#reviews`);
  }

  // Detect a header row; fall back to positional columns.
  let start = 0;
  let cols = { name: 0, rating: 1, comment: 2, avatar: -1, verified: -1 };
  const h = headerIndices(rows[0]);
  if (h.name >= 0 || h.rating >= 0 || h.comment >= 0) {
    start = 1;
    cols = {
      name: h.name >= 0 ? h.name : 0,
      rating: h.rating >= 0 ? h.rating : 1,
      comment: h.comment >= 0 ? h.comment : 2,
      avatar: h.avatar,
      verified: h.verified,
    };
  }

  const data = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const ratingRaw = parseFloat((r[cols.rating] ?? "").trim());
    if (!Number.isFinite(ratingRaw)) continue; // skip rows without a rating
    const rating = Math.min(5, Math.max(1, Math.round(ratingRaw)));
    const authorName = ((r[cols.name] ?? "").trim() || "Anonymous").slice(0, 120);
    const comment = (r[cols.comment] ?? "").trim().slice(0, 2000);
    data.push({
      productId,
      authorName,
      rating,
      comment,
      avatarUrl:
        cols.avatar >= 0 && /^https?:\/\//i.test((r[cols.avatar] ?? "").trim())
          ? (r[cols.avatar] ?? "").trim().slice(0, 500)
          : "",
      verified: cols.verified >= 0 ? csvBool(r[cols.verified]) : false,
      published: true,
      isAdminManaged: true,
    });
  }

  if (data.length > 0) {
    await prisma.review.createMany({ data });
    await revalidateForProduct(productId);
  }
  redirect(`/admin/products/${productId}?imported=${data.length}#reviews`);
}
