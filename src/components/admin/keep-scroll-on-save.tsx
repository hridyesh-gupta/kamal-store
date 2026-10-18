"use client";

import { useEffect, useInsertionEffect, useLayoutEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Longer than the slowest save (running automation), short enough not to linger. */
const WINDOW_MS = 60 * 1000;

/**
 * Keeps the page where it was when a save lands back on the same screen.
 *
 * Saving redirects to the screen it came from with a message in the query
 * string (`?saved=1`, `?msg=rule-saved`). Next.js treats a changed query string
 * as a new page, and scrolls a new page to the top unless its top is already
 * on screen. That is why the first save after opening a screen jumped to the
 * top while later saves didn't: by then the URL no longer changed. A server
 * action's redirect can't be told `scroll: false`, so the position is put back
 * instead — after Next.js moves it, before the browser paints.
 *
 * It must be rendered after the page in the tree: layout effects run in tree
 * order, so that is what makes the restore run after Next.js's own scroll.
 *
 * Only a navigation that follows a form submission, and stays on the same
 * path, is affected. Following a link, going back, or a save that moves to a
 * different screen all keep Next.js's normal behaviour.
 */
export function KeepScrollOnSave() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const position = useRef(0);
  const submitted = useRef<{ path: string; at: number } | null>(null);

  useEffect(() => {
    const onSubmit = () => {
      submitted.current = { path: window.location.pathname, at: Date.now() };
    };
    // Following a link or going back is navigation someone asked for.
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a[href]")) {
        submitted.current = null;
      }
    };
    const onPopState = () => {
      submitted.current = null;
    };

    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // Insertion effects run while React is still applying the navigation, ahead
  // of every layout effect and so ahead of Next.js's scroll: the last moment
  // the page is still where it was left. Read here rather than tracked from
  // scroll events, which a browser doesn't dispatch while a tab isn't painting.
  useInsertionEffect(() => {
    position.current = window.scrollY;
  }, [pathname, searchParams]);

  useLayoutEffect(() => {
    const save = submitted.current;
    submitted.current = null;
    if (!save || save.path !== pathname) return;
    if (Date.now() - save.at > WINDOW_MS) return;
    window.scrollTo(0, position.current);
  }, [pathname, searchParams]);

  return null;
}
