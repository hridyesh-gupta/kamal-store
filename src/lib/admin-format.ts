// Date/time formatting for admin reports. Rendered on the server (Cloud Run runs
// in UTC), so we pin to IST — the store is India-based — for consistent display.
const TZ = "Asia/Kolkata";

export function fmtDateTime(d: Date): string {
  return d.toLocaleString("en-IN", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function fmtDate(d: Date): string {
  return d.toLocaleDateString("en-IN", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * How long ago, in words: "just now", "20 minutes ago", "3 days ago".
 *
 * An exact timestamp answers "when"; this answers "is this still worth chasing",
 * which is the actual question in front of an abandoned checkout.
 */
export function fmtAge(d: Date, now = new Date()): string {
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}

/** IST offset in minutes. The store is India-based; see TZ above. */
const IST_OFFSET_MIN = 5 * 60 + 30;

/** Render a stored instant as the `YYYY-MM-DD` an <input type="date"> wants. */
export function istDateInputValue(d: Date): string {
  const shifted = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Turn a `YYYY-MM-DD` from a date input into the instant that day *ends* in
 * IST. Expiry dates read as inclusive to a human — "expires 10 Sep" means the
 * code still works all through the 10th — so the boundary is 23:59:59.999 IST,
 * not midnight UTC. Returns null for a blank or unparseable value.
 */
export function parseIstEndOfDay(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d] = m;
  const endOfDayUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), 23, 59, 59, 999);
  const t = endOfDayUtc - IST_OFFSET_MIN * 60_000;
  return Number.isFinite(t) ? new Date(t) : null;
}

/**
 * A readable "Chrome on Windows" from a raw user-agent string, for the sign-in
 * log. Deliberately crude: this is a recognition aid ("was that me?"), not
 * device fingerprinting, so an unknown agent falls back to the raw string
 * rather than guessing.
 */
export function fmtUserAgent(ua: string): string {
  if (!ua.trim()) return "Unknown device";

  const browser =
    /Edg\//.test(ua) ? "Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /Chrome\//.test(ua) ? "Chrome"
    : /Firefox\//.test(ua) ? "Firefox"
    : /Safari\//.test(ua) ? "Safari"
    : null;

  const os =
    /Windows NT/.test(ua) ? "Windows"
    : /iPhone|iPad|iPod/.test(ua) ? "iOS"
    : /Mac OS X/.test(ua) ? "macOS"
    : /Android/.test(ua) ? "Android"
    : /Linux/.test(ua) ? "Linux"
    : null;

  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return os;
  return ua.length > 48 ? ua.slice(0, 48) + "…" : ua;
}
