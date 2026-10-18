import { getSettings } from "@/lib/settings";
import { toStoreChrome } from "@/lib/store-chrome";
import { StoreFooterView } from "./store-footer-view";

// The storefront footer, with its data loaded on the server. The markup lives
// in StoreFooterView so the client-side error page can show the same footer.
export async function StoreFooter() {
  const settings = await getSettings();
  return <StoreFooterView chrome={toStoreChrome(settings)} />;
}
