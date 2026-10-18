/**
 * A product's deliverables are either files we host (uploaded to R2) or plain
 * external links the admin pasted in. The uploader records links with no byte
 * size, so that's what tells the two apart everywhere they're rendered.
 */
export function isExternalLink(sizeBytes: number): boolean {
  return sizeBytes <= 0;
}

/** "PNG" from "Road to Wiki.png"; blank when the name has no extension. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  const ext = name.slice(dot + 1);
  return /^[a-z0-9]{1,8}$/i.test(ext) ? ext.toUpperCase() : "";
}

/** "1.2 MB", the way Gumroad's file list gives a size. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}
