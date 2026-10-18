"use client";

import { useRef, useState } from "react";
import { CropModal } from "./crop-modal";
import {
  ACCEPT_ATTR,
  dropClasses,
  uploadBlob,
  uploadFileAsIs,
  useImageDrop,
  useUnsavedUploads,
  type Uploaded,
} from "./upload-shared";

/**
 * A branding image: upload it, drop it, or paste a URL.
 *
 * The URL box stays because these two settings were URL boxes before, and
 * somebody may already be pointing at an image hosted elsewhere. Taking that
 * away to add uploading would be a downgrade for them.
 *
 * `aspect` decides whether it crops. A round avatar has to be square, so it
 * crops. A logo is whatever shape the logo is - cropping one to a fixed ratio
 * would squash or clip somebody's wordmark, so it uploads untouched.
 */
export function BrandImageField({
  name,
  label,
  hint,
  defaultValue = "",
  aspect,
  preview = "rect",
}: {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: string;
  /** Omit to upload the file as it is, with no crop step. */
  aspect?: number;
  preview?: "rect" | "circle";
}) {
  const [url, setUrl] = useState(defaultValue);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uploads = useUnsavedUploads();

  /** Upload, show it, and let go of whatever it replaced. */
  async function replaceWith(upload: () => Promise<Uploaded>) {
    setUploading(true);
    setError("");
    const previous = url;
    try {
      const uploaded = await upload();
      uploads.track(uploaded);
      setUrl(uploaded.url);
      // Only an unsaved upload goes here; a saved or pasted URL is untouched.
      if (previous) uploads.release(previous);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handle(file: File) {
    setError("");
    if (aspect !== undefined) {
      setCropSrc(URL.createObjectURL(file));
      return;
    }
    await replaceWith(() => uploadFileAsIs(file));
  }

  async function onCropped(blob: Blob) {
    setCropSrc(null);
    await replaceWith(() => uploadBlob(blob));
  }

  const drop = useImageDrop((files) => handle(files[0]), {
    disabled: uploading,
  });

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-[var(--admin-text)]">
        {label}
      </span>

      <div
        {...drop.handlers}
        className={`flex flex-wrap items-center gap-4 rounded-xl border p-3 ${dropClasses(
          drop.over
        )}`}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt=""
            className={`border border-[var(--admin-border)] bg-[var(--admin-panel)] object-contain ${
              preview === "circle"
                ? "h-16 w-16 rounded-full object-cover"
                : "h-16 max-w-[180px] rounded-lg px-2"
            }`}
          />
        ) : (
          <div
            className={`flex flex-shrink-0 items-center justify-center border border-dashed border-[var(--admin-border)] text-xs text-[var(--admin-muted)] ${
              preview === "circle"
                ? "h-16 w-16 rounded-full"
                : "h-16 w-[120px] rounded-lg"
            }`}
          >
            None
          </div>
        )}

        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] px-3 py-1.5 text-sm font-semibold text-[var(--admin-text)] hover:bg-[var(--admin-hover)] disabled:opacity-60"
            >
              {uploading ? "Uploading…" : url ? "Replace image" : "Upload image"}
            </button>
            {url && (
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
            )}
          </div>
          <span className="text-xs text-[var(--admin-muted)]">
            {drop.over
              ? "Drop it here"
              : "…or drag an image onto this box, or paste a URL below."}
          </span>
        </div>
      </div>

      {/* The single source of truth the form submits. */}
      <input
        type="url"
        name={name}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://…"
        className="mt-2 w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-sm text-[var(--admin-text)] outline-none transition-colors focus:border-[#ff90e8]"
      />

      {hint && (
        <span className="mt-1.5 block text-xs text-[var(--admin-muted)]">
          {hint}
        </span>
      )}
      {error && (
        <p className="mt-1 text-sm font-semibold text-[#dc341e]">{error}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handle(f);
          e.target.value = "";
        }}
      />

      {cropSrc && aspect !== undefined && (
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
