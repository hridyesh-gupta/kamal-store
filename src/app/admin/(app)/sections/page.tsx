import { ChevronUp, ChevronDown } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Input } from "@/components/ui/input";
import { SubmitButton, IconSubmitButton } from "@/components/admin/submit-button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader, EmptyState, Row } from "@/components/admin/ui";
import {
  createSection,
  renameSection,
  deleteSection,
  moveSection,
} from "@/app/actions/section-actions";

export const metadata = { title: "Sections" };

export default async function AdminSections() {
  const sections = await prisma.section.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { products: true } } },
  });

  const arrowCls =
    "cursor-pointer rounded-md px-1 py-0.5 text-[var(--admin-muted)] hover:bg-[var(--admin-hover)] hover:text-[var(--admin-text)] disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent";

  return (
    <div>
      <PageHeader
        title="Sections"
        subtitle="Group products under named headings on your store landing page. Order them here; assign products to a section from the product editor."
      />

      <form
        action={createSection}
        className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4"
      >
        <label className="block min-w-[220px] flex-1">
          <span className="mb-1.5 block text-sm font-medium text-[var(--admin-text)]">
            New section
          </span>
          <Input name="title" placeholder="e.g. Build Your Business" required />
        </label>
        <SubmitButton pendingLabel="Adding…">Add section</SubmitButton>
      </form>

      {sections.length === 0 ? (
        <EmptyState>
          No sections yet. Products without a section appear in a single
          ungrouped grid on the store.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {sections.map((s, i) => (
            <Row key={s.id}>
              <div className="flex flex-col">
                <form action={moveSection.bind(null, s.id, "up")}>
                  <IconSubmitButton
                    disabled={i === 0}
                    label="Move up"
                    className={arrowCls}
                  >
                    <ChevronUp size={16} />
                  </IconSubmitButton>
                </form>
                <form action={moveSection.bind(null, s.id, "down")}>
                  <IconSubmitButton
                    disabled={i === sections.length - 1}
                    label="Move down"
                    className={arrowCls}
                  >
                    <ChevronDown size={16} />
                  </IconSubmitButton>
                </form>
              </div>

              <form
                action={renameSection.bind(null, s.id)}
                className="flex min-w-[240px] flex-1 items-center gap-2"
              >
                <Input
                  name="title"
                  defaultValue={s.title}
                  className="flex-1"
                  required
                />
                <SubmitButton variant="outline" size="sm" pendingLabel="Saving…">
                  Save
                </SubmitButton>
              </form>

              <span className="text-xs text-[var(--admin-muted)]">
                {s._count.products} product{s._count.products === 1 ? "" : "s"}
              </span>

              <form action={deleteSection.bind(null, s.id)}>
                <ConfirmButton
                  message={`Delete section "${s.title}"? Products in it become ungrouped.`}
                  pendingLabel="Deleting…"
                  className="cursor-pointer rounded-xl border border-[#dc341e] px-3 py-1.5 text-sm font-semibold text-[#dc341e] hover:bg-[#dc341e]/10"
                >
                  Delete
                </ConfirmButton>
              </form>
            </Row>
          ))}
        </div>
      )}
    </div>
  );
}
