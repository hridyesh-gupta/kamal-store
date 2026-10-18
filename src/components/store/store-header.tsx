import { cookies } from "next/headers";
import { getSettings } from "@/lib/settings";
import { CURRENCY_SET_AT, isStale } from "@/lib/currency";
import { toStoreChrome } from "@/lib/store-chrome";
import { StoreHeaderView } from "./store-header-view";

// The storefront header, with its data loaded on the server. The markup lives
// in StoreHeaderView so the client-side error page can show the same header.
export async function StoreHeader() {
  const settings = await getSettings();

  // A stored currency older than the last settings change is not trusted, so
  // the detector runs again instead of leaving a returning visitor pinned to a
  // guess made before the admin switched the store to auto.
  const currencyStale = isStale(
    (await cookies()).get(CURRENCY_SET_AT)?.value,
    settings.updatedAt
  );

  return (
    <StoreHeaderView chrome={toStoreChrome(settings)} currencyStale={currencyStale} />
  );
}
