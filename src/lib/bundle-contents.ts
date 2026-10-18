import { prisma } from "./prisma";

// The database half of bundles. The pure pricing helper is in ./bundles so
// client components can use it without pulling in Prisma.

/** The products each of `bundleIds` contains, in the order the bundle lists them. */
export async function bundleContentIds(
  bundleIds: string[]
): Promise<Map<string, string[]>> {
  const contents = new Map<string, string[]>();
  if (bundleIds.length === 0) return contents;
  const rows = await prisma.bundleProduct.findMany({
    where: { bundleId: { in: bundleIds }, bundle: { isBundle: true } },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { bundleId: true, productId: true },
  });
  for (const row of rows) {
    const list = contents.get(row.bundleId) ?? [];
    list.push(row.productId);
    contents.set(row.bundleId, list);
  }
  return contents;
}

/**
 * Whether `bundleId` is a bundle containing `productId`. That is what makes an
 * offer an upsell: "this, and more" rather than "something else".
 */
export async function bundleIncludes(
  bundleId: string,
  productId: string
): Promise<boolean> {
  const row = await prisma.bundleProduct.findFirst({
    where: { bundleId, productId, bundle: { isBundle: true } },
    select: { id: true },
  });
  return row !== null;
}

/**
 * The products a bundle may contain, from the ids its editor submitted: ones
 * that exist, that are not bundles themselves — a bundle inside a bundle is
 * refused, as it is on Gumroad — and that are not the bundle being saved.
 * Each appears once, in the order submitted.
 */
export async function eligibleBundleItems(
  ids: string[],
  bundleId?: string
): Promise<string[]> {
  const unique = [...new Set(ids)].filter((id) => id && id !== bundleId);
  if (unique.length === 0) return [];
  const found = await prisma.product.findMany({
    where: { id: { in: unique }, isBundle: false },
    select: { id: true },
  });
  const allowed = new Set(found.map((p) => p.id));
  return unique.filter((id) => allowed.has(id));
}

/**
 * Every product the bundle editor offers to include.
 *
 * Hidden products are deliberately still listed. Filtering them out would show
 * an existing bundle that contains one with that item unticked, and the next
 * save would drop it silently - the editor submits the ticked ids wholesale.
 * They are labelled Hidden instead, so the choice is visible rather than made
 * for you.
 */
export function bundleOptions() {
  return prisma.product.findMany({
    where: { isBundle: false },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      published: true,
      archived: true,
      coverImageUrl: true,
      accentColor: true,
      priceInr: true,
      priceUsd: true,
      payWhatYouWant: true,
      minPriceInr: true,
      minPriceUsd: true,
    },
  });
}

/**
 * What a bundle order delivers, with each product's files, in the order given
 * (the order recorded when it was bought). A product deleted since has nothing
 * left to deliver and is left out.
 */
export async function deliveredProducts(ids: string[]) {
  if (ids.length === 0) return [];
  const products = await prisma.product.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      name: true,
      accentColor: true,
      coverImageUrl: true,
      files: {
        orderBy: { position: "asc" },
        select: { id: true, name: true, sizeBytes: true },
      },
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  return ids.flatMap((id) => {
    const product = byId.get(id);
    return product ? [product] : [];
  });
}

/** The names of `ids`, in that order, skipping any deleted since. */
export async function productNames(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await prisma.product.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r.name]));
  return ids.flatMap((id) => {
    const name = byId.get(id);
    return name === undefined ? [] : [name];
  });
}
