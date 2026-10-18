"use client";

import { useRef, useState } from "react";
import { Field, Input, Select, Textarea, CheckboxRow } from "@/components/ui/input";
import { SubmitButton } from "@/components/admin/submit-button";
import { createOffer, updateOffer } from "@/app/actions/offer-actions";
import { OFFER_TYPES } from "@/lib/offers";
import { productStatus } from "@/lib/product-status";
import type { UpsellType } from "@/lib/constants";

export type OfferValues = {
  productId: string;
  offerProductId: string;
  type: UpsellType;
  title: string;
  description: string;
  discountPercent: number;
  active: boolean;
  onProductPage: boolean;
  onCheckoutPage: boolean;
  onPurchasePage: boolean;
};

type Placement = { product: boolean; checkout: boolean; purchase: boolean };

/** Where each kind of offer goes when nobody has said otherwise. */
function defaultPlacement(type: UpsellType): Placement {
  return {
    product: type === "upsell",
    checkout: false,
    purchase: type === "cross_sell",
  };
}

const BLANK: OfferValues = {
  productId: "",
  offerProductId: "",
  type: "upsell",
  title: "",
  description: "",
  discountPercent: 0,
  active: true,
  onProductPage: true,
  onCheckoutPage: false,
  onPurchasePage: false,
};

const checkboxCls =
  "h-4 w-4 cursor-pointer rounded border border-[var(--admin-border)] accent-[#ff90e8]";
const checkLabelCls =
  "flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--admin-text)]";

/**
 * Create/edit form for an offer. The type says what is being offered; for an
 * upsell or a cross-sell, the "Show it on" boxes say where — the product page,
 * the checkout, the purchase page after payment, or any mix of them.
 */
export function OfferForm({
  products,
  mode,
  id,
  initial,
  onDone,
}: {
  products: {
    id: string;
    name: string;
    published: boolean;
    archived: boolean;
    isBundle: boolean;
  }[];
  mode: "create" | "edit";
  id?: string;
  initial?: OfferValues;
  onDone?: React.ReactNode;
}) {
  const start = initial ?? BLANK;
  const [type, setType] = useState<UpsellType>(start.type);
  const [placement, setPlacement] = useState<Placement>({
    product: start.onProductPage,
    checkout: start.onCheckoutPage,
    purchase: start.onPurchasePage,
  });
  // Once the boxes have been ticked by hand, changing the type leaves them be.
  const placementTouched = useRef(mode === "edit");
  const action = mode === "edit" && id ? updateOffer.bind(null, id) : createOffer;
  const hint = OFFER_TYPES.find((t) => t.value === type)?.hint ?? "";
  // A suggestion, not a default: the storefront prints nothing when the
  // heading is blank, so the wording that used to be the fallback lives in the
  // placeholder and the hint instead.
  const headingExample =
    type === "upsell" ? "Get the whole bundle" : "You might also like";
  // An upsell can only offer a bundle.
  const offerChoices =
    type === "upsell" ? products.filter((p) => p.isBundle) : products;

  function changeType(next: UpsellType) {
    setType(next);
    const nothingTicked = !placement.product && !placement.checkout && !placement.purchase;
    if (next !== "order_bump" && (!placementTouched.current || nothingTicked)) {
      setPlacement(defaultPlacement(next));
    }
  }

  function tick(where: keyof Placement, on: boolean) {
    placementTouched.current = true;
    setPlacement((current) => ({ ...current, [where]: on }));
  }

  const option = (p: (typeof products)[number]) => (
    <option key={p.id} value={p.id}>
      {p.name}
      {productStatus(p).suffix}
    </option>
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field
          label="When buying"
          hint="The trigger product. The offer is shown around this product."
        >
          <Select name="productId" required defaultValue={start.productId}>
            <option value="">Select a product…</option>
            {products.map(option)}
          </Select>
        </Field>

        <Field
          label="Offer them"
          hint={
            type === "upsell"
              ? "A bundle that includes the product above. Must be published, or buyers never see the offer."
              : "Must be published, or buyers never see the offer."
          }
        >
          <Select
            name="offerProductId"
            required
            defaultValue={start.offerProductId}
          >
            <option value="">
              {type !== "upsell"
                ? "Select a product…"
                : offerChoices.length === 0
                  ? "No bundles yet"
                  : "Select a bundle…"}
            </option>
            {offerChoices.map(option)}
          </Select>
        </Field>

        <Field label="Type" hint={hint}>
          <Select
            name="type"
            value={type}
            onChange={(e) => changeType(e.target.value as UpsellType)}
          >
            {OFFER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>

        {type !== "order_bump" && (
          <fieldset className="sm:col-span-2 lg:col-span-3">
            <legend className="mb-1.5 block text-sm font-medium text-[var(--admin-text)]">
              Show it on
            </legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <label className={checkLabelCls}>
                <input
                  type="checkbox"
                  name="onProductPage"
                  checked={placement.product}
                  onChange={(e) => tick("product", e.target.checked)}
                  className={checkboxCls}
                />
                Product page
              </label>
              <label className={checkLabelCls}>
                <input
                  type="checkbox"
                  name="onCheckoutPage"
                  checked={placement.checkout}
                  onChange={(e) => tick("checkout", e.target.checked)}
                  className={checkboxCls}
                />
                Checkout
              </label>
              <label className={checkLabelCls}>
                <input
                  type="checkbox"
                  name="onPurchasePage"
                  checked={placement.purchase}
                  onChange={(e) => tick("purchase", e.target.checked)}
                  className={checkboxCls}
                />
                Purchase page (after payment)
              </label>
            </div>
          </fieldset>
        )}

        <Field
          label="Heading"
          hint={
            type === "order_bump"
              ? "A short flag above this add-on, like “Most buyers add this”. Blank shows just the product."
              : `A short heading above this offer, like “${headingExample}”. Blank shows no heading.`
          }
        >
          <Input
            name="title"
            defaultValue={start.title}
            maxLength={120}
            placeholder={
              type === "order_bump" ? "Most buyers add this" : headingExample
            }
          />
        </Field>

        <Field
          label="Discount on the offer"
          hint="Percent off the offered product's price. 0 = full price."
        >
          <Input
            name="discountPercent"
            type="number"
            min={0}
            max={100}
            defaultValue={start.discountPercent}
          />
        </Field>

        <Field label="Pitch" className="sm:col-span-2 lg:col-span-1">
          <Textarea
            name="description"
            rows={2}
            maxLength={300}
            defaultValue={start.description}
            placeholder="One line on why they want this too."
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <CheckboxRow name="active" label="Active" defaultChecked={start.active} />
        <div className="ml-auto flex items-center gap-2">
          {onDone}
          <SubmitButton pendingLabel={mode === "edit" ? "Saving…" : "Creating…"}>
            {mode === "edit" ? "Save offer" : "Create offer"}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
