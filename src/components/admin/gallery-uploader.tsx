"use client";

import { useRef, useState } from "react";
import { CropModal } from "./crop-modal";
import { GripVertical } from "lucide-react";
import {
  ACCEPT_ATTR,
  dropClasses,
  moveItem,
  uploadBlob,
  useDragReorder,
  useImageDrop,
  useUnsavedUploads,
} from "./upload-shared";

// Multiple images with upload + crop. Writes the list of public URLs as a JSON
// array into a hidden form input named `name`. The FIRST image is used as the
// hero on the product page; the rest appear in the gallery below it.
export function GalleryUploader({
  name,
  aspect,
  defaultValue = [],
  label = "Product images",
  hint,
  heroBadge = true,
}: {
  name: string;
  aspect: number;
  defaultValue?: string[];
  /** Heading above the tray. The store hero reuses this uploader. */
  label?: string;
  /** Replaces the default caption under the tray. */
  hint?: string;
  /** Whether to flag the first image as the hero. */
  heroBadge?: boolean;
}) {
  const [urls, setUrls] = useState<string[]>(defaultValue);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uploads = useUnsavedUploads();

  async function onCropped(blob: Blob) {
    setCropSrc(null);
    setUploading(true);
    setError("");
    try {
      const upload = await uploadBlob(blob);
      uploads.track(upload);
      setUrls((prev) => [...prev, upload.url]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      nextInQueue();
    }
  }

  function remove(i: number) {
    const url = urls[i];
    setUrls((prev) => prev.filter((_, x) => x !== i));
    if (url) uploads.release(url);
  }

  /**
   * Drop several at once, cropped one after another.
   *
   * The crop step takes one image at a time, so extras queue up and the modal
   * reopens for each. Dropping five images and cropping five in a row beats
   * five trips through a file dialog.
   */
  // A ref, not state: nothing on screen depends on what is still queued, and
  // re-rendering the gallery between crops would only make it flicker.
  const queueRef = useRef<File[]>([]);

  function enqueue(files: File[]) {
    const [first, ...rest] = files;
    queueRef.current = rest;
    setCropSrc(URL.createObjectURL(first));
  }

  function nextInQueue() {
    const [next, ...remaining] = queueRef.current;
    queueRef.current = remaining;
    setCropSrc(next ? URL.createObjectURL(next) : null);
  }

  const drop = useImageDrop(enqueue, { multiple: true, disabled: uploading });
  const reorder = useDragReorder((from, to) =>
    setUrls((prev) => moveItem(prev, from, to))
  );

  return (
    <div>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <input type="hidden" name={name} value={JSON.stringify(urls)} />

      <div
        {...drop.handlers}
        className={`flex flex-wrap gap-3 rounded-xl border p-3 ${
          drop.over ? dropClasses(true) : "border-transparent"
        }`}
      >
        {urls.map((u, i) => (
          <div
            key={u}
            {...reorder.itemProps(i)}
            aria-label={`Image ${i + 1} of ${urls.length}. Drag to reorder, or use the arrow keys.`}
            className={`relative cursor-grab rounded-xl outline-none transition-opacity active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#ff90e8] ${
              reorder.dragging === i ? "opacity-40" : ""
            } ${
              reorder.over === i && reorder.dragging !== i
                ? "ring-2 ring-[#c026a0]"
                : ""
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={u}
              alt=""
              draggable={false}
              className="pointer-events-none w-40 rounded-xl border border-[var(--admin-border)] object-cover"
              style={{ aspectRatio: String(aspect) }}
            />
            <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-black/55 p-1 text-white">
              <GripVertical size={13} />
            </span>
            {heroBadge && i === 0 && (
              <span className="absolute left-1 top-1 rounded-xl border border-[var(--admin-border)] bg-[#ff90e8] px-1.5 py-0.5 text-[10px] font-bold">
                Hero
              </span>
            )}
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label="Remove image"
              className="absolute -right-2 -top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#dc341e] text-xs font-bold text-white"
            >
              ✕
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className={`flex w-40 cursor-pointer items-center justify-center rounded-xl border p-2 text-center text-sm font-semibold text-[var(--admin-muted)] hover:border-solid disabled:opacity-60 ${dropClasses(
            drop.over
          )}`}
          style={{ aspectRatio: String(aspect) }}
        >
          {uploading
            ? "Uploading…"
            : drop.over
              ? "Drop them here"
              : "Drag images here, or click to choose"}
        </button>
      </div>

      <span className="mt-1 block text-xs text-[var(--admin-muted)]">
        {hint ??
          "The first image is shown as the hero on the product page."}{" "}
        Drop several at once and you&apos;ll be asked to crop them one after
        another. Drag a tile to reorder, or focus one and use the arrow keys.
      </span>
      {error && <p className="mt-1 text-sm font-semibold text-[#dc341e]">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) enqueue(files);
          e.target.value = "";
        }}
      />

      {cropSrc && (
        <CropModal
          src={cropSrc}
          aspect={aspect}
          onCancel={() => {
            // Cancelling drops the whole batch, not just this one: being asked
            // to crop four more after saying no is not what cancel means.
            queueRef.current = [];
            setCropSrc(null);
          }}
          onCropped={onCropped}
        />
      )}
    </div>
  );
}
