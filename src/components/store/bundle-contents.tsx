import Link from "next/link";
import type { RatingSummary } from "@/lib/ratings";

export type BundleContentsItem = {
  id: string;
  name: string;
  /** Null for a draft product: it is still delivered, but has no page to open. */
  href: string | null;
  coverImageUrl: string;
  accentColor: string;
  rating: RatingSummary;
  priceLabel: string;
};

/** Boxicons' filled star — the icon Gumroad's list uses (`Star pack="filled"`). */
function FilledStar() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="size-5 shrink-0"
    >
      <path d="M21.947 9.179a1.001 1.001 0 0 0-.868-.676l-5.701-.453-2.467-5.461a.998.998 0 0 0-1.822-.001L8.622 8.05l-5.701.453a1 1 0 0 0-.619 1.713l4.213 4.107-1.49 6.452a1 1 0 0 0 1.53 1.057L12 18.202l5.445 3.63a1.001 1.001 0 0 0 1.517-1.106l-1.829-6.4 4.536-4.082c.297-.268.406-.686.278-1.065z" />
    </svg>
  );
}

/**
 * "This bundle contains..." on a bundle's page.
 *
 * Ported from Gumroad's product page (components/Product/index.tsx) and the
 * CartItem pieces it builds the list from (components/CartItemList.tsx), onto
 * the --store-* tokens: a flush thumbnail, a rule, the name and rating, and the
 * product's own price at the end — struck through whenever the bundle costs
 * less than its products bought one at a time.
 *
 * Unlike Gumroad, where only the name is a link, the whole row opens the
 * product: the title link's ::after is stretched over the row, so the link
 * still announces itself by the product's name alone.
 */
export function BundleContents({
  items,
  struck,
}: {
  items: BundleContentsItem[];
  struck: boolean;
}) {
  const titleClass = "line-clamp-2 text-base font-medium no-underline sm:text-lg";

  return (
    <section className="grid gap-4 px-5 py-5 sm:px-6 sm:py-6">
      <h2 className="text-xl">This bundle contains...</h2>
      <div role="list" className="border border-[var(--store-line)] bg-[var(--store-bg)]">
        {items.map((item) => {
          const title = <h4 className="font-bold break-words">{item.name}</h4>;
          return (
            <div
              key={item.id}
              role="listitem"
              className="relative border-[var(--store-line)] not-first:border-t"
            >
              <section className="flex flex-row">
                <figure
                  className="h-16 w-16 shrink-0 overflow-hidden sm:h-28 sm:w-28"
                  style={{ backgroundColor: item.accentColor }}
                >
                  {item.coverImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverImageUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                </figure>
                <section className="flex min-h-16 min-w-2/5 flex-1 flex-col justify-center gap-1 self-stretch border-l border-[var(--store-line)] p-4 sm:h-28">
                  {item.href ? (
                    <Link
                      href={item.href}
                      className={`${titleClass} after:absolute after:inset-0`}
                    >
                      {title}
                    </Link>
                  ) : (
                    <div className={titleClass}>{title}</div>
                  )}
                  <div className="flex shrink-0 items-center gap-1" aria-label="Rating">
                    <FilledStar />
                    {`${item.rating.average.toFixed(1)} (${item.rating.count})`}
                  </div>
                </section>
                <section className="ml-auto flex max-w-1/2 shrink-0 flex-row items-start gap-4 p-4 text-right">
                  <span className="whitespace-nowrap" aria-label="Price">
                    {struck ? <s>{item.priceLabel}</s> : item.priceLabel}
                  </span>
                </section>
              </section>
            </div>
          );
        })}
      </div>
    </section>
  );
}
