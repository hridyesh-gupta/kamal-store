export type SocialKey = "twitter" | "instagram" | "website";

function InstagramIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20" />
    </svg>
  );
}

type SocialSettings = {
  twitter: string;
  instagram: string;
  website: string;
  primarySocial: string;
};

export type SocialItem = { key: SocialKey; href: string };

/** All configured social handles, in a stable order. */
export function getSocials(s: SocialSettings): SocialItem[] {
  const list: SocialItem[] = [];
  if (s.twitter) list.push({ key: "twitter", href: s.twitter });
  if (s.instagram) list.push({ key: "instagram", href: s.instagram });
  if (s.website) list.push({ key: "website", href: s.website });
  return list;
}

/** The handle shown in the header (primary), and the rest for the footer. */
export function splitSocials(s: SocialSettings): {
  primary: SocialItem | null;
  rest: SocialItem[];
} {
  const all = getSocials(s);
  const primary = all.find((x) => x.key === s.primarySocial) ?? all[0] ?? null;
  const rest = all.filter((x) => x.key !== primary?.key);
  return { primary, rest };
}

const LABELS: Record<SocialKey, string> = {
  twitter: "X (Twitter)",
  instagram: "Instagram",
  website: "Website",
};

export function SocialIconLink({
  item,
  className = "",
}: {
  item: SocialItem;
  className?: string;
}) {
  return (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={LABELS[item.key]}
      className={`flex h-11 w-11 items-center justify-center rounded-none border border-[var(--store-line-soft)] text-base font-bold text-[var(--store-fg)] transition-colors hover:bg-[var(--store-hover)] ${className}`}
    >
      {item.key === "twitter" ? (
        <span>𝕏</span>
      ) : item.key === "instagram" ? (
        <InstagramIcon />
      ) : (
        <GlobeIcon />
      )}
    </a>
  );
}
