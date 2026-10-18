"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * The bits every image picker in the admin needs.
 *
 * Split out because there were three uploaders that each opened a file dialog
 * and none that accepted a dropped file, which is the way most people expect to
 * add an image now. Doing it once means dragging behaves identically on the
 * product cover, the gallery, the logo and the avatar.
 */

const ALLOWED = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];

export const ACCEPT_ATTR = ALLOWED.join(",");

/** One file this editor uploaded, with the proof needed to delete it again. */
export type Uploaded = { url: string; receipt: string };

/** Upload a blob to R2 and return its public URL and receipt. */
export async function uploadBlob(
  blob: Blob,
  filename = "image.webp",
  type = "image/webp"
): Promise<Uploaded> {
  const fd = new FormData();
  fd.append("file", new File([blob], filename, { type }));
  const res = await fetch("/api/admin/upload-image", {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Upload failed");
  return {
    url: data.url as string,
    receipt: typeof data.receipt === "string" ? data.receipt : "",
  };
}

/** Upload a picked file unchanged, for pictures that must not be cropped. */
export function uploadFileAsIs(file: File): Promise<Uploaded> {
  return uploadBlob(file, file.name, file.type);
}

// ---- Uploads that are never saved -----------------------------------------
//
// A picked file goes to R2 straight away so the editor can show it, long
// before the form is saved. The save actions delete files a save stops using,
// but a file that was never saved never reaches them: removing it before
// saving, or refreshing or closing the tab, left it in the bucket for good.
//
// So each uploader holds on to the uploads it made that no save has stored
// yet, and gives them up the moment they can no longer be used:
//   - removed or replaced in the editor: deleted at once;
//   - the form is saved: what the save submitted is the save's to keep, and
//     anything dropped along the way is deleted;
//   - the editor closes (in-app navigation) or the page goes away (refresh,
//     close, another address): all of them are deleted.
// A file that has been saved is never deleted from here. Taking it out of the
// editor only counts once the form is saved again, and the save action
// deletes it then, exactly as before.

const DISCARD_URL = "/api/admin/uploads/discard";

function discard(items: Uploaded[], { beacon = false } = {}) {
  if (items.length === 0) return;
  const body = JSON.stringify({ items });
  // While the page unloads, a beacon is the one request the browser commits
  // to finish sending.
  if (
    beacon &&
    typeof navigator.sendBeacon === "function" &&
    navigator.sendBeacon(DISCARD_URL, new Blob([body], { type: "application/json" }))
  ) {
    return;
  }
  // keepalive lets the request outlive the editor unmounting mid-flight.
  void fetch(DISCARD_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

function drain(pending: Map<string, string>): Uploaded[] {
  const items = [...pending].map(([url, receipt]) => ({ url, receipt }));
  pending.clear();
  return items;
}

/** Every mounted uploader's unsaved uploads, so an unload sends one request. */
const pendingLists = new Set<Map<string, string>>();
let listeningForUnload = false;

function listenForUnload() {
  if (listeningForUnload) return;
  listeningForUnload = true;
  let discardedOnHide = false;

  window.addEventListener("pagehide", (event) => {
    const items = [...pendingLists].flatMap(drain);
    if (items.length === 0) return;
    discard(items, { beacon: true });
    if (event.persisted) discardedOnHide = true;
  });

  // Going Back can restore the page from the back/forward cache exactly as it
  // was left — showing uploads that were deleted on the way out. Reloading
  // brings the editor back in line with what is actually saved.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && discardedOnHide) window.location.reload();
  });
}

/**
 * Keep track of an uploader's unsaved uploads (see above). Render it inside
 * the <form> the uploader belongs to: a save is detected from that form's
 * submission.
 */
export function useUnsavedUploads() {
  const pendingRef = useRef<Map<string, string>>(new Map());
  const mountedRef = useRef(false);
  const { pending: saving, data } = useFormStatus();

  useEffect(() => {
    const pending = pendingRef.current;
    mountedRef.current = true;
    pendingLists.add(pending);
    listenForUnload();
    return () => {
      mountedRef.current = false;
      pendingLists.delete(pending);
      // A tick later, because Strict Mode and Fast Refresh unmount and mount
      // again straight away, and that must not delete uploads still on screen.
      setTimeout(() => {
        if (!mountedRef.current) discard(drain(pending));
      }, 0);
    };
  }, []);

  // A submission settles everything pending. Whatever it carries is the save's
  // to store; anything it doesn't carry was dropped or typed over, and nothing
  // will ever use it.
  useEffect(() => {
    if (!saving || !data) return;
    const submitted: string[] = [];
    data.forEach((value) => {
      if (typeof value === "string") submitted.push(value);
    });
    discard(
      drain(pendingRef.current).filter(
        ({ url }) => !submitted.some((value) => value.includes(url))
      )
    );
  }, [saving, data]);

  /** Record a finished upload. One that finishes after the editor closed goes at once. */
  const track = useCallback((upload: Uploaded) => {
    if (!upload.receipt) return;
    if (!mountedRef.current) {
      discard([upload]);
      return;
    }
    pendingRef.current.set(upload.url, upload.receipt);
  }, []);

  /**
   * The editor stopped using `url`. Deleted now if no save has stored it; a
   * saved file is left for the next save to clean up.
   */
  const release = useCallback((url: string) => {
    const pending = pendingRef.current;
    const receipt = pending.get(url);
    if (receipt === undefined) return;
    pending.delete(url);
    discard([{ url, receipt }]);
  }, []);

  return { track, release };
}

export function isAllowedImage(file: File): boolean {
  return ALLOWED.includes(file.type);
}

export type DropState = {
  /** True while a file is being dragged over the target. */
  over: boolean;
  /** Spread onto the element that should accept drops. */
  handlers: {
    onDragOver: (e: React.DragEvent) => void;
    onDragEnter: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
  };
};

/**
 * Accept dropped image files.
 *
 * preventDefault on dragover is what stops the browser doing its own thing -
 * without it the page just navigates to the dropped file and the user loses
 * whatever they had typed into the form.
 */
export function useImageDrop(
  onFiles: (files: File[]) => void,
  opts: { multiple?: boolean; disabled?: boolean } = {}
): DropState {
  const [over, setOver] = useState(false);
  const { multiple = false, disabled = false } = opts;

  const stop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return {
    over: over && !disabled,
    handlers: {
      onDragOver: stop,
      onDragEnter: (e) => {
        stop(e);
        if (!disabled) setOver(true);
      },
      onDragLeave: (e) => {
        stop(e);
        setOver(false);
      },
      onDrop: (e) => {
        stop(e);
        setOver(false);
        if (disabled) return;
        const files = Array.from(e.dataTransfer.files).filter(isAllowedImage);
        if (files.length === 0) return;
        onFiles(multiple ? files : files.slice(0, 1));
      },
    },
  };
}

/** Border and background for a drop target, so all of them look the same. */
export function dropClasses(over: boolean): string {
  return over
    ? "border-solid border-[#c026a0] bg-[#ff90e8]/10"
    : "border-dashed border-[var(--admin-border)] bg-[var(--admin-bg)]";
}

/** Move one item within a list, returning a new array. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= list.length ||
    to >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export type ReorderState = {
  /** Index currently being dragged, or null. */
  dragging: number | null;
  /** Index the dragged item would land on, for the drop indicator. */
  over: number | null;
  /** Spread onto each reorderable tile. */
  itemProps: (index: number) => {
    draggable: true;
    onDragStart: (e: React.DragEvent) => void;
    onDragOver: (e: React.DragEvent) => void;
    onDragEnter: () => void;
    onDrop: (e: React.DragEvent) => void;
    onDragEnd: () => void;
    onKeyDown: (e: React.KeyboardEvent) => void;
    tabIndex: 0;
  };
};

/**
 * Drag one tile onto another to reorder a list.
 *
 * Reordering used to mean removing an image and adding it back in the right
 * place — which, for a gallery, also meant re-uploading it.
 *
 * Arrow keys move the focused tile as well. Drag-and-drop is unusable with a
 * keyboard, and "hold the mouse steady across a 200px tray" is a poor way to
 * make a small correction even with one.
 *
 * The dragged payload is deliberately left empty of files: `useImageDrop`
 * ignores drops that carry none, so an internal reorder never registers as
 * someone dropping a new image onto the tray.
 */
export function useDragReorder(
  onReorder: (from: number, to: number) => void
): ReorderState {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const finish = (to: number) => {
    if (dragging !== null) onReorder(dragging, to);
    setDragging(null);
    setOver(null);
  };

  return {
    dragging,
    over,
    itemProps: (index: number) => ({
      draggable: true,
      tabIndex: 0,
      onDragStart: (e: React.DragEvent) => {
        setDragging(index);
        e.dataTransfer.effectAllowed = "move";
        // Firefox refuses to start a drag unless something is set.
        e.dataTransfer.setData("text/plain", String(index));
      },
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      },
      onDragEnter: () => setOver(index),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        finish(index);
      },
      onDragEnd: () => {
        setDragging(null);
        setOver(null);
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        onReorder(index, index + (e.key === "ArrowLeft" ? -1 : 1));
      },
    }),
  };
}
