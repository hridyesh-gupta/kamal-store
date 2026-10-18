import { Input, Textarea, CheckboxRow } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Badge } from "@/components/ui/badge";
import { ReviewAvatarField } from "./review-avatar-field";
import {
  adminAddReview,
  adminUpdateReview,
  adminDeleteReview,
  importReviews,
} from "@/app/actions/review-actions";

type ReviewRow = {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  avatarUrl: string;
  verified: boolean;
  published: boolean;
  featured: boolean;
  isAdminManaged: boolean;
};

export function AdminReviews({
  productId,
  reviews,
  imported,
}: {
  productId: string;
  reviews: ReviewRow[];
  imported?: string;
}) {
  return (
    <section
      id="reviews"
      className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5"
    >
      <h2 className="text-base font-bold text-[var(--admin-text)]">Reviews</h2>
      <p className="mb-4 mt-1 text-sm text-[var(--admin-muted)]">
        Edit the wording, hide, feature, or add reviews. A photo and the
        verified tick are optional — without a photo the storefront shows the
        reviewer&apos;s initial. The headline rating number is set in the
        “Ratings &amp; sales display” section above.
      </p>

      {imported !== undefined && (
        <p
          className={`mb-4 rounded-[var(--radius-gum)] px-3 py-2 text-sm font-semibold ${Number(imported) > 0
              ? "bg-[#1f9d55]/15 text-[#1f9d55]"
              : "bg-[#ffc900]/20 text-[#8a6d00]"
            }`}
        >
          {Number(imported) > 0
            ? `Imported ${imported} review${imported === "1" ? "" : "s"} ✓`
            : "No reviews imported, check the CSV has a valid rating column."}
        </p>
      )}

      {/* Bulk import from CSV */}
      <form
        action={importReviews.bind(null, productId)}
        className="mb-5 flex flex-col gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3"
      >
        <h3 className="text-sm font-bold">Import from CSV</h3>
        <p className="text-xs text-[var(--admin-muted)]">
          Columns: <strong>name</strong>, <strong>rating</strong> (1–5),{" "}
          <strong>comment</strong>, and optionally <strong>avatar</strong> (an
          image URL) and <strong>verified</strong> (yes/true/1). A header row is
          optional. Rows without a valid rating are skipped.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            name="file"
            accept=".csv,text/csv"
            required
            className="text-sm file:mr-3 file:cursor-pointer file:rounded-xl file:border file:border-[var(--admin-border)] file:bg-[var(--admin-panel)] file:px-3 file:py-1.5 file:text-sm file:font-semibold"
          />
          <SubmitButton size="sm" variant="dark" pendingLabel="Importing…">
            Import reviews
          </SubmitButton>
        </div>
      </form>

      <div className="flex flex-col gap-3">
        {reviews.length === 0 && (
          <p className="text-sm text-[var(--admin-muted)]">No reviews yet.</p>
        )}
        {reviews.map((r) => (
          <div
            key={r.id}
            className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3"
          >
            <form
              action={adminUpdateReview.bind(null, r.id)}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <Badge color={r.isAdminManaged ? "purple" : "white"}>
                  {r.isAdminManaged ? "Admin" : "Buyer"}
                </Badge>
                {!r.published && <Badge color="white">Hidden</Badge>}
                {r.featured && <Badge color="yellow">Featured</Badge>}
              </div>
              <div className="grid grid-cols-[1fr_5rem] gap-2">
                <Input
                  name="authorName"
                  defaultValue={r.authorName}
                  placeholder="Author"
                />
                <Input
                  name="rating"
                  type="number"
                  min="1"
                  max="5"
                  defaultValue={r.rating}
                />
              </div>
              <Textarea name="comment" rows={2} defaultValue={r.comment} />
              <ReviewAvatarField name="avatarUrl" defaultValue={r.avatarUrl} />
              <div className="flex flex-wrap items-center gap-4">
                <CheckboxRow
                  name="published"
                  label="Published"
                  defaultChecked={r.published}
                />
                <CheckboxRow
                  name="featured"
                  label="Featured"
                  defaultChecked={r.featured}
                />
                <CheckboxRow
                  name="verified"
                  label="Verified"
                  defaultChecked={r.verified}
                />
                <SubmitButton size="sm" pendingLabel="Saving…">
                  Save
                </SubmitButton>
              </div>
            </form>
            <form action={adminDeleteReview.bind(null, r.id)} className="mt-2">
              <ConfirmButton
                message="Delete this review?"
                pendingLabel="Deleting…"
                className="cursor-pointer text-sm font-semibold text-[#dc341e] hover:underline"
              >
                Delete review
              </ConfirmButton>
            </form>
          </div>
        ))}
      </div>

      {/* Add a review */}
      <form
        action={adminAddReview.bind(null, productId)}
        className="mt-5 flex flex-col gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3"
      >
        <h3 className="text-sm font-bold">Add a review</h3>
        <div className="grid grid-cols-[1fr_5rem] gap-2">
          <Input name="authorName" placeholder="Author name" />
          <Input
            name="rating"
            type="number"
            min="1"
            max="5"
            defaultValue={5}
          />
        </div>
        <Textarea name="comment" rows={2} placeholder="Review text" />
        <ReviewAvatarField name="avatarUrl" />
        <div className="flex flex-wrap items-center gap-4">
          <CheckboxRow name="published" label="Published" defaultChecked />
          <CheckboxRow name="featured" label="Featured" />
          <CheckboxRow name="verified" label="Verified" />
          <SubmitButton size="sm" variant="dark" pendingLabel="Adding…">
            Add review
          </SubmitButton>
        </div>
      </form>
    </section>
  );
}
