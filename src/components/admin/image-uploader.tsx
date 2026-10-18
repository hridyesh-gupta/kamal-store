"use client";

import { useRef, useState } from "react";
import { CropModal } from "./crop-modal";
import {
  ACCEPT_ATTR,
  dropClasses,
  uploadBlob,
  useImageDrop,
  useUnsavedUploads,
} from "./upload-shared";

// Single image with upload + crop. Writes the resulting public URL into a
// hidden form input named `name`. Used for the square store-card cover image.
export function ImageUploader({
  name,
  label,
  hint,
  aspect,
  defaultValue = "",
}: {
  name: string;
  label: string;
  hint?: string;
  aspect: number;
  defaultValue?: string;
}) {
  const [url, setUrl] = useState(defaultValue);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uploads = useUnsavedUploads();

  function pick(file: File) {
    setError("");
    setCropSrc(URL.createObjectURL(file));
  }

  // Dropping and clicking land in the same place: pick a file, then crop it.
  const drop = useImageDrop((files) => pick(files[0]), { disabled: uploading });

  async function onCropped(blob: Blob) {
    setCropSrc(null);
    setUploading(true);
    setError("");
    const previous = url;
    try {
      const upload = await uploadBlob(blob);
      uploads.track(upload);
      setUrl(upload.url);
      // A replaced image that was never saved has nothing left to use it.
      if (previous) uploads.release(previous);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <input type="hidden" name={name} value={url} />

      {url ? (
        <div
          {...drop.handlers}
          className={`flex items-center gap-3 rounded-xl border p-2 ${
            drop.over
              ? dropClasses(true)
              : "border-transparent"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt=""
            className="w-40 rounded-xl border border-[var(--admin-border)] object-cover"
            style={{ aspectRatio: String(aspect) }}
          />
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-1.5 text-sm font-semibold hover:bg-[var(--admin-hover)]"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={() => {
                uploads.release(url);
                setUrl("");
              }}
              className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-1.5 text-sm font-semibold text-[#dc341e]"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          {...drop.handlers}
          className={`flex w-full cursor-pointer items-center justify-center rounded-xl border px-4 py-8 text-sm font-semibold text-[var(--admin-muted)] hover:border-solid disabled:opacity-60 ${dropClasses(
            drop.over
          )}`}
        >
          {uploading
            ? "Uploading…"
            : drop.over
              ? "Drop the image here"
              : "Drag an image here, or click to choose"}
        </button>
      )}

      {hint && <span className="mt-1 block text-xs text-[var(--admin-muted)]">{hint}</span>}
      {error && <p className="mt-1 text-sm font-semibold text-[#dc341e]">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) pick(f);
          e.target.value = "";
        }}
      />

      {cropSrc && (
        <CropModal
          src={cropSrc}
          aspect={aspect}
          onCancel={() => setCropSrc(null)}
          onCropped={onCropped}
        />
      )}
    </div>
  );
}
