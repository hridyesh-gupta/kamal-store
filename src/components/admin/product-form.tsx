import { Field, Input, Select, CheckboxRow } from "@/components/ui/input";
import { FormSection } from "@/components/admin/ui";
import { StickySave } from "@/components/admin/sticky-save";
import { ImageUploader } from "./image-uploader";
import { GalleryUploader } from "./gallery-uploader";
import { FileUploader, type FileItem } from "./file-uploader";
import { BundleProductsField, type BundleOption } from "./bundle-products-field";
import { RichTextEditor } from "./rich-text-editor";
import { PricingFields } from "./pricing-fields";

type ProductLike = {
  name: string;
  slug: string;
  summary: string;
  description: string;
  coverImageUrl: string;
  accentColor: string;
  flagColor: string;
  sectionId: string | null;
  priceInr: number | null;
  priceUsd: number | null;
  payWhatYouWant: boolean;
  minPriceInr: number;
  minPriceUsd: number;
  published: boolean;
  overrideRatings: boolean;
  overrideRatingAverage: number;
  overrideRatingCount: number;
  overrideSalesCount: number | null;
};

export type SectionOption = { id: string; title: string };

/** A product delivers files of its own; a bundle delivers other products. */
export type ProductKind = "product" | "bundle";

/** Rail items for the sections this form renders. The edit page appends its
 *  own (reviews, danger zone), which live outside the form. */
export function productNav(kind: ProductKind) {
  return [
    { id: "essential", label: "Essential" },
    ...(kind === "bundle"
      ? [
          { id: "contents", label: "Products" },
          { id: "files", label: "Images" },
        ]
      : [{ id: "files", label: "Images & files" }]),
    { id: "pricing", label: "Pricing" },
    { id: "ratings", label: "Ratings" },
  ];
}

// minor units -> major-unit string for the input default value. null and 0 are
// different answers here: an empty box means "not sold in this currency", a
// typed 0 means free, so 0 has to render as "0" and only null renders blank.
const major = (v: number | null | undefined) =>
  v === null || v === undefined ? "" : (v / 100).toString();

export function ProductForm({
  action,
  product,
  kind = "product",
  sections = [],
  galleryImages = [],
  files = [],
  bundleOptions = [],
  bundleItemIds = [],
  submitLabel,
  pendingLabel,
}: {
  action: (formData: FormData) => void | Promise<void>;
  product?: ProductLike;
  kind?: ProductKind;
  sections?: SectionOption[];
  galleryImages?: string[];
  files?: FileItem[];
  /** Products a bundle can include. Only read when kind is "bundle". */
  bundleOptions?: BundleOption[];
  /** The bundle's current products, in order. */
  bundleItemIds?: string[];
  submitLabel: string;
  pendingLabel: string;
}) {
  const p = product;
  const isBundle = kind === "bundle";
  // Buyer reviews move an overridden average to values like 4.8125. The box
  // steps in tenths and the browser refuses to submit anything finer, so it
  // shows the tenth the storefront shows.
  const shownAverage = p?.overrideRatingAverage
    ? String(Math.round(p.overrideRatingAverage * 10) / 10)
    : "";
  return (
    <form action={action} className="flex flex-col gap-5">
      {/* Only a new product says what kind it is; after that the server reads
          it from the database. */}
      {isBundle && !p && <input type="hidden" name="kind" value="bundle" />}

      <FormSection id="essential" title="Essential details">
        <Field label="Name">
          <Input name="name" defaultValue={p?.name} required />
        </Field>
        <Field label="URL slug" hint="Leave blank to auto-generate from the name.">
          <Input name="slug" defaultValue={p?.slug} placeholder="my-product" />
        </Field>
        <Field
          label="Summary"
          hint="One line shown under the title and on cards. Formatting is kept on the product page; cards, search results and emails use the plain words."
        >
          <RichTextEditor
            name="summary"
            defaultValue={p?.summary}
            placeholder="The one-line pitch"
            minHeight={64}
            maxHeight={160}
            inlineOnly
          />
        </Field>
        <Field
          label="Description"
          hint="The main body of the product page. Use headings, lists and links to break it up."
        >
          <RichTextEditor
            name="description"
            defaultValue={p?.description}
            placeholder="What they get, who it's for, why it's worth it…"
            minHeight={260}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Accent" hint="Card background shown before an image loads.">
            <input
              type="color"
              name="accentColor"
              defaultValue={p?.accentColor ?? "#FF90E8"}
              className="h-10 w-16 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)]"
            />
          </Field>
          <Field label="Price flag color" hint="The price ribbon on the card.">
            <input
              type="color"
              name="flagColor"
              defaultValue={p?.flagColor || p?.accentColor || "#FF90E8"}
              className="h-10 w-16 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)]"
            />
          </Field>
        </div>

        <Field
          label="Section"
          hint="Groups this product under a heading on the store. Manage sections under Admin → Sections."
        >
          <Select name="sectionId" defaultValue={p?.sectionId ?? ""}>
            <option value="">No section (ungrouped)</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>

        <div className="border-t border-[var(--admin-border)] pt-4">
          <CheckboxRow
            name="published"
            label="Published (visible on the storefront)"
            defaultChecked={p?.published}
          />
        </div>
      </FormSection>

      {isBundle && (
        <FormSection
          id="contents"
          title="Products in this bundle"
          desc="Buyers get every product here, with all of its files, as soon as they pay."
        >
          <BundleProductsField
            name="bundleProductIds"
            options={bundleOptions}
            defaultValue={bundleItemIds}
          />
        </FormSection>
      )}

      <FormSection
        id="files"
        title={isBundle ? "Images" : "Images & files"}
        desc={
          isBundle
            ? "The card image and gallery shown on the store."
            : "The card image and gallery shown on the store, plus everything the buyer gets after paying."
        }
      >
        <ImageUploader
          name="coverImageUrl"
          label="Store card image (square)"
          hint="Shown on the storefront grid. Crop to choose the visible square."
          aspect={1}
          defaultValue={p?.coverImageUrl}
        />

        <GalleryUploader
          name="galleryImages"
          aspect={16 / 9}
          defaultValue={galleryImages}
        />

        {/* A bundle delivers its products' files, so it has none of its own. */}
        {!isBundle && <FileUploader name="productFiles" defaultValue={files} />}
      </FormSection>

      <FormSection
        id="pricing"
        title="Pricing"
        desc="A product is priced either at a fixed amount or by a pay-what-you-want minimum. Whichever one isn't in use is greyed out, and keeps its value for when you switch back."
      >
        <PricingFields
          priceInr={p?.priceInr}
          priceUsd={p?.priceUsd}
          payWhatYouWant={p?.payWhatYouWant}
          minPriceInr={p?.minPriceInr}
          minPriceUsd={p?.minPriceUsd}
        />
      </FormSection>

      <FormSection
        id="ratings"
        title="Ratings & sales display"
        desc="Override the numbers shown on the storefront. Real reviews still appear in the list; these only change the headline average, count and sales."
      >
        <CheckboxRow
          name="overrideRatings"
          label="Override the displayed rating"
          defaultChecked={p?.overrideRatings}
        />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Displayed average (0–5)">
            <Input
              name="overrideRatingAverage"
              type="number"
              step="0.1"
              min="0"
              max="5"
              defaultValue={shownAverage}
            />
            <input type="hidden" name="overrideRatingAverageLoaded" value={shownAverage} />
          </Field>
          <Field label="Displayed rating count">
            <Input
              name="overrideRatingCount"
              type="number"
              step="1"
              min="0"
              defaultValue={p?.overrideRatingCount || ""}
            />
            <input
              type="hidden"
              name="overrideRatingCountLoaded"
              value={p?.overrideRatingCount || ""}
            />
          </Field>
        </div>
        <Field
          label="Displayed sales count"
          hint="Leave blank to show the real number of sales."
        >
          <Input
            name="overrideSalesCount"
            type="number"
            step="1"
            min="0"
            defaultValue={p?.overrideSalesCount ?? ""}
          />
          <input
            type="hidden"
            name="overrideSalesCountLoaded"
            value={p?.overrideSalesCount ?? ""}
          />
        </Field>
      </FormSection>

      <StickySave label={submitLabel} pendingLabel={pendingLabel} />
    </form>
  );
}
