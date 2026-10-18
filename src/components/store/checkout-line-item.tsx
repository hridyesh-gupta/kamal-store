import Link from "next/link";

export type CheckoutBundleItem = {
  id: string;
  name: string;
  /** Null for a draft product: still delivered, but no page to open. */
  href: string | null;
  coverImageUrl: string;
  accentColor: string;
};

/**
 * The product being bought, as Gumroad's cart shows a line
 * (components/Checkout/index.tsx and CartItemList.tsx), ported onto the
 * --store-* tokens: the thumbnail, the name with the creator linked under it,
 * and the price at the end of the same row. A bundle lists what it contains
 * underneath.
 */
export function CheckoutLineItem({
  name,
  href,
  coverImageUrl,
  accentColor,
  creatorName,
  priceLabel,
  bundle,
}: {
  name: string;
  href: string;
  coverImageUrl: string;
  accentColor: string;
  creatorName: string;
  priceLabel: string;
  bundle: CheckoutBundleItem[];
}) {
  return (
    <div role="list">
      <div role="listitem">
        <section className="flex flex-row gap-4 p-4 sm:gap-5 sm:p-5">
          <figure
            className="h-16 w-16 shrink-0 overflow-hidden border border-[var(--store-line)] sm:h-30 sm:w-30"
            style={{ backgroundColor: accentColor }}
          >
            {coverImageUrl && (
              <Link href={href} tabIndex={-1} aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverImageUrl} alt="" className="h-full w-full object-cover" />
              </Link>
            )}
          </figure>

          {/* min-w-2/5 is Gumroad's floor: a long price must not squeeze the
              name down to a letter per line. The name wraps rather than
              truncating mid-word. */}
          <section className="flex min-w-2/5 flex-1 flex-col gap-1">
            <h2 className="line-clamp-2 text-base font-medium sm:text-lg">
              <Link href={href} className="no-underline">
                {name}
              </Link>
            </h2>
            <Link
              href="/"
              className="line-clamp-2 text-sm text-[var(--store-fg-soft)] underline-offset-2 hover:underline"
            >
              {creatorName}
            </Link>
          </section>

          <section className="ml-auto flex max-w-1/2 flex-col items-end gap-1 text-right">
            <span className="text-base font-bold sm:text-lg" aria-label="Price">
              {priceLabel}
            </span>
          </section>
        </section>

        {bundle.length > 0 && (
          <section className="flex flex-col gap-4 p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="flex flex-col gap-3">
              <h3>This bundle contains...</h3>
              <div role="list" className="overflow-hidden border border-[var(--store-line)]">
                {bundle.map((item) => (
                  <div
                    key={item.id}
                    role="listitem"
                    className="border-[var(--store-line)] not-first:border-t"
                  >
                    <section className="flex flex-row">
                      <figure
                        className="h-20 w-20 shrink-0 overflow-hidden"
                        style={{ backgroundColor: item.accentColor }}
                      >
                        {item.coverImageUrl &&
                          (item.href ? (
                            <Link href={item.href} tabIndex={-1} aria-hidden="true">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.coverImageUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            </Link>
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.coverImageUrl}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ))}
                      </figure>
                      <section className="flex h-20 min-w-0 flex-1 flex-col justify-center gap-1 self-stretch border-l border-[var(--store-line)] p-4">
                        <h4 className="line-clamp-1 text-base font-medium sm:text-lg">
                          {item.name}
                        </h4>
                      </section>
                    </section>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
