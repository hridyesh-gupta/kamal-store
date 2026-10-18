import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

// Displays a 0..5 average as filled/half/empty stars. Read-only.
export function StarRating({
  average,
  count,
  size = 16,
  showNumber = true,
  label = "average",
  className,
}: {
  average: number;
  count?: number;
  size?: number;
  showNumber?: boolean;
  /**
   * How the number beside the stars reads. "average" is the compact
   * "4.8 (36)" used in tight spots; "ratings" is the product page's
   * "9,495 ratings", which puts the weight on how many people rated it
   * rather than on repeating a score the stars already show.
   */
  label?: "average" | "ratings";
  className?: string;
}) {
  const rounded = Math.round(average * 2) / 2; // nearest half
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((i) => {
          const fill = rounded >= i ? 1 : rounded >= i - 0.5 ? 0.5 : 0;
          return (
            <span
              key={i}
              className="relative inline-block"
              style={{ width: size, height: size }}
            >
              <Star
                size={size}
                className="absolute inset-0 text-current opacity-30"
                strokeWidth={1.5}
              />
              {fill > 0 && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${fill * 100}%` }}
                >
                  <Star
                    size={size}
                    className="fill-current text-current"
                    strokeWidth={1.5}
                  />
                </span>
              )}
            </span>
          );
        })}
      </div>
      {showNumber &&
        (label === "ratings" ? (
          typeof count === "number" && (
            <span className="text-sm font-medium">
              {count.toLocaleString("en-IN")} rating{count === 1 ? "" : "s"}
            </span>
          )
        ) : (
          <span className="text-sm font-medium">
            {average.toFixed(1)}
            {typeof count === "number" && (
              <span className="text-muted"> ({count})</span>
            )}
          </span>
        ))}
    </div>
  );
}
