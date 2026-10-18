"use client";

import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { submitReview, type ReviewState } from "@/app/actions/review-actions";
import { cn } from "@/lib/utils";

// The rating card on the purchase page, worded and laid out like Gumroad's
// ReviewForm: the prompt and the stars on one line, then the written review
// and the button.
export function ReviewForm({
  token,
  initialRating = 0,
  initialComment = "",
  alreadyReviewed = false,
}: {
  token: string;
  initialRating?: number;
  initialComment?: string;
  alreadyReviewed?: boolean;
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(
    submitReview,
    {}
  );
  const [rating, setRating] = useState(initialRating);
  const [hover, setHover] = useState(0);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="rating" value={rating} />

      {state.error && (
        <p className="text-sm font-semibold text-red-400">{state.error}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          {alreadyReviewed ? "Your rating:" : "Liked it? Give it a rating:"}
        </span>
        <div className="flex items-center">
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setRating(i)}
              className="cursor-pointer p-0.5"
              aria-label={`${i} star${i > 1 ? "s" : ""}`}
            >
              <Star
                size={22}
                strokeWidth={1.5}
                className={cn(
                  "text-[var(--store-fg-faint)]",
                  (hover || rating) >= i && "fill-[var(--store-fg)] text-[var(--store-fg)]"
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <textarea
        name="comment"
        rows={3}
        defaultValue={initialComment}
        placeholder="Want to leave a written review?"
        className="w-full border border-[var(--store-line-soft)] bg-transparent px-3 py-2 text-[var(--store-fg)] placeholder:text-[var(--store-fg-faint)] outline-none focus:border-[var(--store-line)]"
      />

      {state.ok && (
        <p className="text-sm font-semibold text-green-400">Thanks for your review!</p>
      )}

      <div>
        <button
          type="submit"
          disabled={pending}
          className="bg-[var(--store-fg)] px-4 py-2 text-sm font-bold text-[var(--store-bg)] transition-colors hover:bg-[var(--store-fg-soft)] disabled:opacity-60"
        >
          {pending ? "Saving…" : alreadyReviewed ? "Update review" : "Post review"}
        </button>
      </div>
    </form>
  );
}
