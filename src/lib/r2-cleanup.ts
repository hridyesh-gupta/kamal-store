import { prisma } from "./prisma";
import { deleteFromR2, keyFromPublicUrl } from "./r2";

/**
 * Deleting uploaded files at the moment they stop being used.
 *
 * Called from the save actions, after the database has been updated: the new
 * state is already stored, so "is this still referenced?" has one true answer
 * and the check cannot race the write it is about.
 *
 * There is no sweeper and no scheduled job. A file is deleted when a save
 * removes the last reference to it, or not at all.
 *
 * The reference check is the part that matters. The same URL can legitimately
 * appear in more than one place — a cover image also used in the gallery, one
 * picture reused across two products, an avatar shared by several reviews — so
 * a URL dropped from one field is only deleted once nothing else points at it.
 * Without that, editing one product would break another.
 */

/** Every column that can hold an uploaded file's URL. */
async function isStillReferenced(url: string): Promise<boolean> {
  const [product, image, file, review, settings] = await Promise.all([
    prisma.product.count({ where: { coverImageUrl: url } }),
    prisma.productImage.count({ where: { url } }),
    prisma.productFile.count({ where: { url } }),
    prisma.review.count({ where: { avatarUrl: url } }),
    prisma.settings.count({
      where: {
        OR: [
          { logoUrl: url },
          { avatarUrl: url },
          { coverUrl: url },
          // Hero images are a JSON array in a text column, so this is a
          // substring test rather than an equality one.
          { heroImages: { contains: url } },
        ],
      },
    }),
  ]);
  return product + image + file + review + settings > 0;
}

/**
 * Delete the files in `candidates` that nothing references any more.
 *
 * Safe to call with anything: URLs that aren't ours, blanks and duplicates are
 * all filtered out before a single request is made. Never throws — a failed
 * cleanup is logged, not surfaced, because it must not turn a successful save
 * into an error the seller sees.
 */
export async function deleteUnreferencedFiles(
  candidates: (string | null | undefined)[]
): Promise<number> {
  const urls = [...new Set(candidates.filter((u): u is string => Boolean(u)))]
    // Only files in this project's own prefix on our own host survive this.
    .filter((u) => keyFromPublicUrl(u) !== null);
  if (urls.length === 0) return 0;

  let deleted = 0;
  for (const url of urls) {
    try {
      if (await isStillReferenced(url)) continue;
      if (await deleteFromR2(url)) deleted += 1;
    } catch (error) {
      console.error("Cleanup failed for", url, error);
    }
  }
  return deleted;
}

/**
 * The URLs a product currently holds, for diffing against what a save keeps.
 * Collected before the update so the difference can be handed to
 * `deleteUnreferencedFiles` afterwards.
 */
export async function productFileUrls(productId: string): Promise<string[]> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      coverImageUrl: true,
      images: { select: { url: true } },
      files: { select: { url: true } },
    },
  });
  if (!product) return [];
  return [
    product.coverImageUrl,
    ...product.images.map((i) => i.url),
    ...product.files.map((f) => f.url),
  ].filter(Boolean);
}
