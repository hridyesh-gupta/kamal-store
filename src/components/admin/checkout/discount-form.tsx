"use client";

import { useState } from "react";
import { Field, Input, Select, CheckboxRow } from "@/components/ui/input";
import { productStatus } from "@/lib/product-status";
import { SubmitButton } from "@/components/admin/submit-button";
import { createDiscount, updateDiscount } from "@/app/actions/discount-actions";
import type { Currency, DiscountType } from "@/lib/constants";

export type DiscountValues = {
  code: string;
  type: DiscountType;
  percent: number;
  amount: number; // minor units
  currency: Currency;
  productId: string | null;
  maxRedemptions: number | null;
  expiresAt: string; // YYYY-MM-DD, blank = never
  active: boolean;
};

const BLANK: DiscountValues = {
  code: "",
  type: "percent",
  percent: 10,
  amount: 0,
  currency: "INR",
  productId: null,
  maxRedemptions: null,
  expiresAt: "",
  active: true,
};

/**
 * Create/edit form for a discount code. `type` decides which of the two amount
 * fields matters, so only the relevant one is rendered — a percent code with a
 * stale fixed amount sitting in it is confusing to read back later.
 *
 * The server re-reads and re-validates everything; this is only about not
 * asking for numbers that won't be used.
 */
export function DiscountForm({
  products,
  mode,
  id,
  initial,
  onDone,
}: {
  products: { id: string; name: string; published: boolean; archived: boolean }[];
  mode: "create" | "edit";
  id?: string;
  initial?: DiscountValues;
  onDone?: React.ReactNode;
}) {
  const start = initial ?? BLANK;
  const [type, setType] = useState<DiscountType>(start.type);
  const action =
    mode === "edit" && id ? updateDiscount.bind(null, id) : createDiscount;

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field
          label="Code"
          hint="Letters, numbers, - and _. Buyers type this at checkout."
        >
          <Input
            name="code"
            required
            defaultValue={start.code}
            placeholder="LAUNCH20"
            maxLength={32}
            autoCapitalize="characters"
            className="uppercase"
          />
        </Field>

        <Field label="Discount type">
          <Select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value as DiscountType)}
          >
            <option value="percent">Percentage off</option>
            <option value="fixed">Fixed amount off</option>
          </Select>
        </Field>

        {type === "percent" ? (
          <Field label="Percent off" hint="1-100.">
            <Input
              name="percent"
              type="number"
              min={1}
              max={100}
              required
              defaultValue={start.percent || 10}
            />
          </Field>
        ) : (
          <Field
            label="Amount off"
            hint="A fixed-amount code only applies in the currency you pick."
          >
            <div className="flex gap-2">
              <Select
                name="currency"
                defaultValue={start.currency}
                className="w-24"
              >
                <option value="INR">₹ INR</option>
                <option value="USD">$ USD</option>
              </Select>
              <Input
                name="amount"
                type="number"
                min={0.01}
                step={0.01}
                required
                defaultValue={start.amount ? start.amount / 100 : ""}
                placeholder="200"
                className="flex-1"
              />
            </div>
          </Field>
        )}

        <Field
          label="Applies to"
          hint="Storewide codes work on every product's checkout."
        >
          <Select name="productId" defaultValue={start.productId ?? ""}>
            <option value="">Storewide</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {productStatus(p).suffix}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Max redemptions" hint="Blank = unlimited.">
          <Input
            name="maxRedemptions"
            type="number"
            min={1}
            defaultValue={start.maxRedemptions ?? ""}
            placeholder="Unlimited"
          />
        </Field>

        <Field label="Expires" hint="Blank = never. Valid through this date (IST).">
          <Input name="expiresAt" type="date" defaultValue={start.expiresAt} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <CheckboxRow name="active" label="Active" defaultChecked={start.active} />
        <div className="ml-auto flex items-center gap-2">
          {onDone}
          <SubmitButton pendingLabel={mode === "edit" ? "Saving…" : "Creating…"}>
            {mode === "edit" ? "Save code" : "Create code"}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
