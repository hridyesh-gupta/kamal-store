/**
 * The settings the store's header and footer are drawn from.
 *
 * Split out of the settings row so the root layout can hand exactly these to
 * the error page: that page is a client component, so it can't load settings
 * itself, and an error page without the store's own header reads like a
 * different site.
 */
export type StoreChrome = {
  storeName: string;
  avatarUrl: string;
  headerRating: string;
  headerReviewCount: number;
  headerProductCount: number;
  twitter: string;
  instagram: string;
  website: string;
  primarySocial: string;
};

/** Just the header and footer's fields, so nothing else from settings reaches the browser. */
export function toStoreChrome(s: StoreChrome): StoreChrome {
  return {
    storeName: s.storeName,
    avatarUrl: s.avatarUrl,
    headerRating: s.headerRating,
    headerReviewCount: s.headerReviewCount,
    headerProductCount: s.headerProductCount,
    twitter: s.twitter,
    instagram: s.instagram,
    website: s.website,
    primarySocial: s.primarySocial,
  };
}
