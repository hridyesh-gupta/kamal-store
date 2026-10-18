"use client";

import { createContext, useContext } from "react";
import type { StoreChrome } from "@/lib/store-chrome";

const StoreChromeContext = createContext<StoreChrome | null>(null);

/** Set by the root layout, for the pages that can't load settings on the server. */
export function StoreChromeProvider({
  chrome,
  children,
}: {
  chrome: StoreChrome;
  children: React.ReactNode;
}) {
  return (
    <StoreChromeContext.Provider value={chrome}>{children}</StoreChromeContext.Provider>
  );
}

/** Null only outside the root layout, i.e. in the global error page. */
export function useStoreChrome(): StoreChrome | null {
  return useContext(StoreChromeContext);
}
