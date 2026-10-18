"use client";

import { useRef, useState } from "react";
import { ExternalLink, GripVertical } from "lucide-react";
import { Input } from "@/components/ui/input";
import { moveItem, useDragReorder, useUnsavedUploads } from "./upload-shared";

export type FileItem = { name: string; url: string; size: number };

function fmtSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Uploads downloadable product files to R2 and writes the list as JSON into a
// hidden form input named `name`. Buyers download these after purchase.
export function FileUploader({
  name,
  defaultValue = [],
}: {
  name: string;
  defaultValue?: FileItem[];
}) {
  const [files, setFiles] = useState<FileItem[]>(defaultValue);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [linkName, setLinkName] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uploads = useUnsavedUploads();

  function addLink() {
    const url = linkUrl.trim();
    if (!/^https?:\/\/.+/i.test(url)) {
      setError("Enter a valid link starting with http(s)://");
      return;
    }
    setError("");
    const label = linkName.trim() || url.replace(/^https?:\/\//, "").slice(0, 60);
    setFiles((prev) => [...prev, { name: label, url, size: 0 }]);
    setLinkName("");
    setLinkUrl("");
  }

  async function onPick(list: FileList) {
    setError("");
    setUploading(true);
    try {
      for (const file of Array.from(list)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/admin/upload-file", {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Upload failed");
        uploads.track({
          url: data.url,
          receipt: typeof data.receipt === "string" ? data.receipt : "",
        });
        setFiles((prev) => [
          ...prev,
          { name: file.name, url: data.url, size: file.size },
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function remove(i: number) {
    const item = files[i];
    setFiles((prev) => prev.filter((_, x) => x !== i));
    // Pasted links were never uploaded, so this only ever affects our files.
    if (item) uploads.release(item.url);
  }

  // Buyers see these in this order on the delivery page, so it is worth being
  // able to change without deleting and re-uploading.
  const reorder = useDragReorder((from, to) =>
    setFiles((prev) => moveItem(prev, from, to))
  );

  return (
    <div>
      <span className="mb-1 block text-sm font-semibold">Downloadable files</span>
      <input type="hidden" name={name} value={JSON.stringify(files)} />

      {files.length > 0 && (
        <ul className="mb-3 flex flex-col gap-2">
          {files.map((f, i) => (
            <li
              key={`${f.url}-${i}`}
              {...reorder.itemProps(i)}
              aria-label={`${f.name}. Drag to reorder, or use the arrow keys.`}
              className={`flex cursor-grab items-center justify-between gap-3 rounded-xl border bg-[var(--admin-bg)] p-2 text-sm outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#ff90e8] ${
                reorder.dragging === i ? "opacity-40" : ""
              } ${
                reorder.over === i && reorder.dragging !== i
                  ? "border-[#c026a0]"
                  : "border-[var(--admin-border)]"
              }`}
            >
              <GripVertical
                size={14}
                className="shrink-0 text-[var(--admin-muted)]"
              />
              <span className="flex-1 truncate font-medium">
                {f.name}{" "}
                <span className="text-[var(--admin-muted)]">
                  ({f.size > 0 ? fmtSize(f.size) : "link"})
                </span>
              </span>
              {/^https?:\/\//i.test(f.url) && (
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  draggable={false}
                  aria-label={`Open ${f.name} in a new tab`}
                  title="Open in new tab"
                  className="flex-shrink-0 cursor-pointer text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
                >
                  <ExternalLink size={15} />
                </a>
              )}
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label="Remove"
                className="flex-shrink-0 cursor-pointer font-bold text-[#dc341e]"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="cursor-pointer rounded-xl border border-dashed border-[var(--admin-border)] bg-[var(--admin-bg)] px-4 py-3 text-sm font-semibold text-[var(--admin-muted)] hover:border-solid disabled:opacity-60"
        >
          {uploading ? "Uploading…" : "+ Upload file"}
        </button>
      </div>

      {/* Or add an external download link (no upload) */}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-xs font-semibold">Label</span>
          <Input
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            placeholder="e.g. Notion template"
          />
        </label>
        <label className="flex-[2]">
          <span className="mb-1 block text-xs font-semibold">Download link</span>
          <Input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <button
          type="button"
          onClick={addLink}
          className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-4 py-2 text-sm font-semibold hover:bg-[var(--admin-hover)]"
        >
          Add link
        </button>
      </div>

      <span className="mt-2 block text-xs text-[var(--admin-muted)]">
        Upload files (max 30&nbsp;MB each) and/or paste external links. Buyers see
        all of them after purchase, forever, from their permanent access link.
      </span>
      {error && <p className="mt-1 text-sm font-semibold text-[#dc341e]">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onPick(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
