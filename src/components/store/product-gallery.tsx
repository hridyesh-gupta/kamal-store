"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Product image carousel: one image at a time in a 16:9 frame, with prev/next
// arrows and clickable dots to jump to any image.
export function ProductGallery({
  images,
  accentColor,
  alt,
  frame = "box",
}: {
  images: string[];
  accentColor: string;
  alt: string;
  /**
   * "box" draws a border on all four sides — the isolated hero on the store
   * page. "flush" draws only the bottom edge, for the product page where the
   * image is the top of one continuous bordered card and the side borders
   * belong to the card, not the image.
   */
  frame?: "box" | "flush";
}) {
  const [index, setIndex] = useState(0);
  const frameCls =
    frame === "flush"
      ? "border-b border-[var(--store-line)]"
      : "border border-[var(--store-line)]";

  if (images.length === 0) {
    return (
      <div
        className={`aspect-[16/9] w-full ${frameCls}`}
        style={{ backgroundColor: accentColor }}
      />
    );
  }

  const go = (n: number) => setIndex((n + images.length) % images.length);

  return (
    <div className="relative w-full">
      <div
        className={`aspect-[16/9] w-full overflow-hidden ${frameCls}`}
        style={{ backgroundColor: accentColor }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={images[index]}
          alt={alt}
          className="h-full w-full object-cover"
        />
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous image"
            className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-black/80"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next image"
            className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-black/80"
          >
            <ChevronRight size={22} />
          </button>

          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
            {images.map((_, d) => (
              <button
                key={d}
                type="button"
                onClick={() => setIndex(d)}
                aria-label={`Go to image ${d + 1}`}
                className={`h-2.5 w-2.5 cursor-pointer rounded-full transition-colors ${
                  d === index ? "bg-white" : "bg-white/40 hover:bg-white/70"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
