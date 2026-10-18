"use client";

import { useRef, useState } from "react";
import { CropModal } from "./crop-modal";
import { ACCEPT_ATTR, uploadBlob, useUnsavedUploads } from "./upload-shared";
import { DEFAULT_REVIEWER_AVATAR } from "@/lib/constants";

/**
 * Compact circular picture picker for one review.
 *
 * Deliberately not `ImageUploader`: that one's empty state is a full-width
 * drop zone, and a product with forty reviews would be forty drop zones tall.
 * This is the same upload-and-crop flow shrunk to sit on a row.
 *
 * The field is optional everywhere — a review with no picture falls back to a
 * monogram on the storefront, which is what most of them will use.
 */
export function ReviewAvatarField({
  name,
  defaultValue = "",
}: {
  name: string;
  defaultValue?: string;
}) {
  const [url, setUrl] = useState(defaultValue);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uploads = useUnsavedUploads();

  async function onCropped(blob: Blob) {
    setCropSrc(null);
    setUploading(true);
    setError("");
    const previous = url;
    try {
      const upload = await uploadBlob(blob);
      uploads.track(upload);
      setUrl(upload.url);
      if (previous) uploads.release(previous);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input type="hidden" name={name} value={url} />

      {/* The empty state shows the default rather than the word "none", so it
          is obvious what the storefront will actually display. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url || DEFAULT_REVIEWER_AVATAR}
        alt=""
        className={`h-9 w-9 shrink-0 rounded-full border object-cover ${
          url
            ? "border-[var(--admin-border)]"
            : "border-dashed border-[var(--admin-border)] opacity-70"
        }`}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--admin-hover)] disabled:opacity-60"
      >
        {uploading ? "Uploading…" : url ? "Replace" : "Use a photo"}
      </button>
      {url && (
        <button
          type="button"
          onClick={() => {
            uploads.release(url);
            setUrl("");
          }}
          title="Go back to the default avatar"
          className="cursor-pointer px-1 text-xs font-semibold text-[#dc341e]"
        >
          Remove
        </button>
      )}
      {error && <span className="text-xs font-semibold text-[#dc341e]">{error}</span>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setCropSrc(URL.createObjectURL(f));
          e.target.value = "";
        }}
      />

      {cropSrc && (
        <CropModal
          src={cropSrc}
          aspect={1}
          onCancel={() => setCropSrc(null)}
          onCropped={onCropped}
        />
      )}
    </div>
  );
}
