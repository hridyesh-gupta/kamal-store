import crypto from "node:crypto";

// Gumroad-style license key: four uppercase hex groups, e.g.
// 3F9A1C7B-2D4E6F80-1A2B3C4D-5E6F7080
export function generateLicenseKey(): string {
  return Array.from({ length: 4 }, () =>
    crypto.randomBytes(4).toString("hex").toUpperCase()
  ).join("-");
}
