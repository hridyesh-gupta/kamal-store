import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ExternalLink, Mail, RefreshCw, ShieldOff, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { fmtDateTime, fmtAge } from "@/lib/admin-format";
import { countryName } from "@/lib/countries";
import { orderStatusMeta } from "@/lib/order-status";
import { displaySource, orderSourceMeta } from "@/lib/order-source";
import { offerTypeLabel } from "@/lib/offers";
import { productNames } from "@/lib/bundle-contents";
import { storeUrl } from "@/lib/mail";
import type { Currency } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { PageHeader, FormSection } from "@/components/admin/ui";
import { CopyBlock } from "@/components/admin/copy-block";
import { SubmitButton } from "@/components/admin/submit-button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { checkOrderNow } from "@/app/actions/reconcile-actions";
import { resendReceipt, setAccessRevoked } from "@/app/actions/order-actions";

export const metadata: Metadata = { title: "Order" };

/** What the last "check with Razorpay" said, in words rather than a verdict code. */
const CHECKED: Record<string, string> = {
  rescued:
    "Razorpay confirmed this payment. The order is marked paid and everything has been delivered - files, licence key and receipt.",
  failed: "Razorpay says the payment was attempted and declined.",
  refunded: "Razorpay says this payment was captured and then refunded.",
  abandoned:
    "Razorpay has no payment attempt against this order, so the buyer never got as far as paying.",
  unknown:
    "No verdict: either Razorpay could not be reached, or the money is authorised but not captured yet. Nothing was changed.",
  "not-applicable":
    "This order never went through Razorpay, so there is nothing to ask about.",
};

/** What happened when the receipt was re-sent. */
const SENT: Record<string, string> = {
  ok: "Receipt sent again to the buyer. It counts against today's email budget like any other receipt.",
  unpaid: "Nothing was sent: this order has not been paid for.",
  unconfigured:
    "Nothing was sent: email is not configured, so the store cannot send anything at all.",
  nolink:
    "Nothing was sent: this order has no access link to put in the email. Run the Razorpay check first.",
};

const ACCESS: Record<string, string> = {
  revoked:
    "Access turned off. The link now refuses every download, including for the bumps in this payment.",
  restored: "Access turned back on. The same link works again.",
};

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs uppercase tracking-wide text-[var(--admin-muted)]">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm text-[var(--admin-text)]">
        {children}
      </dd>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-hover)] p-4 text-sm text-[var(--admin-text)]">
      {children}
    </div>
  );
}

const dash = <span className="text-[var(--admin-muted)]">-</span>;

/**
 * Everything about one order, for the support case: a buyer has an order
 * number and says the thing never arrived.
 *
 * It answers the three questions that matter in that conversation - did the
 * money actually reach Razorpay, why was it this price, and has the access
 * link been opened - and can re-send the receipt or take access away.
 */
export default async function OrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checked?: string; sent?: string; access?: string }>;
}) {
  const { id } = await params;
  const { checked, sent, access } = await searchParams;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      buyer: true,
      product: { select: { id: true, name: true, slug: true } },
      discountCode: { select: { code: true } },
      offer: { select: { id: true, type: true, title: true } },
      downloadTokens: {
        orderBy: { createdAt: "asc" },
        include: {
          _count: { select: { events: true } },
          events: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
      parentOrder: {
        select: { id: true, product: { select: { name: true } } },
      },
      childOrders: {
        orderBy: { createdAt: "asc" },
        include: {
          product: { select: { name: true } },
          downloadTokens: { orderBy: { createdAt: "asc" }, take: 1 },
        },
      },
    },
  });
  if (!order) notFound();

  const meta = orderStatusMeta(order.status);
  const source = orderSourceMeta(displaySource(order));
  const currency = order.currency as Currency;
  const includes = await productNames(order.bundleProductIds);
  const token = order.downloadTokens[0];
  const base = storeUrl();
  const canCheck = order.provider === "razorpay" && order.status !== "paid";
  const revoked = Boolean(token?.expiresAt && token.expiresAt <= new Date());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Order"
        subtitle={`${order.product?.name ?? "Deleted product"} · ${formatMoney(
          order.amount,
          currency
        )} · ${fmtDateTime(order.paidAt ?? order.createdAt)}`}
        action={
          <Link
            href="/admin/sales"
            className="text-sm font-semibold text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
          >
            ← All orders
          </Link>
        }
      />

      {checked && CHECKED[checked] && <Notice>{CHECKED[checked]}</Notice>}
      {sent && SENT[sent] && <Notice>{SENT[sent]}</Notice>}
      {access && ACCESS[access] && <Notice>{ACCESS[access]}</Notice>}

      <FormSection
        id="payment"
        title="Payment"
        desc="What the gateway recorded, and why the buyer paid what they paid."
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Line label="Status">
            <Badge color={meta.color}>{meta.label}</Badge>
          </Line>
          <Line label="Amount">
            {formatMoney(order.amount, currency)} {currency}
          </Line>
          <Line label="Came from">
            <span className="flex flex-wrap items-center gap-2">
              <Badge color={source.color}>{source.label}</Badge>
            </span>
            <span className="mt-1 block text-xs text-[var(--admin-muted)]">
              {source.help}
            </span>
          </Line>
          <Line label="Order number">
            <span className="font-mono text-xs">{order.id}</span>
          </Line>
          <Line label="Placed">{fmtDateTime(order.createdAt)}</Line>
          <Line label="Paid">
            {order.paidAt ? (
              <>
                {fmtDateTime(order.paidAt)}{" "}
                <span className="text-[var(--admin-muted)]">
                  ({fmtAge(order.paidAt)})
                </span>
              </>
            ) : (
              dash
            )}
          </Line>
          <Line label="Provider">{order.provider}</Line>
          <Line label="Razorpay order id">
            {order.providerOrderId ? (
              <span className="font-mono text-xs">{order.providerOrderId}</span>
            ) : (
              dash
            )}
          </Line>
          <Line label="Razorpay payment id">
            {order.providerPaymentId ? (
              <span className="font-mono text-xs">{order.providerPaymentId}</span>
            ) : (
              dash
            )}
          </Line>
          <Line label="Paid with">{order.paymentMethod || dash}</Line>
          {/* The two ways a price can be lower than the sticker: an offer the
              buyer followed, or a code they typed. Never both silently. */}
          <Line label="Offer discount">
            {order.offerDiscountPercent > 0 ? (
              <>
                {order.offerDiscountPercent}% off
                <span className="mt-0.5 block text-xs text-[var(--admin-muted)]">
                  {order.offer
                    ? `from the ${offerTypeLabel(order.offer.type).toLowerCase()}${
                        order.offer.title ? ` "${order.offer.title}"` : ""
                      }`
                    : "from an offer that has since been deleted"}
                </span>
              </>
            ) : (
              dash
            )}
          </Line>
          <Line label="Discount code">{order.discountCode?.code ?? dash}</Line>
          <Line label="Licence key">
            {order.licenseKey ? (
              <span className="font-mono text-xs">{order.licenseKey}</span>
            ) : (
              dash
            )}
          </Line>
          {order.parentOrder && (
            <Line label="Order bump on">
              <Link
                href={`/admin/sales/${order.parentOrder.id}`}
                className="font-semibold text-[#c026a0] hover:underline"
              >
                {order.parentOrder.product?.name ?? "the parent order"}
              </Link>
            </Line>
          )}
        </dl>

        {canCheck && (
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-hover)] p-4">
            <p className="text-sm font-semibold text-[var(--admin-text)]">
              Buyer says they paid?
            </p>
            <p className="mt-1 text-sm text-[var(--admin-muted)]">
              Ask Razorpay about this one order. If the money was really taken,
              the order is marked paid and delivered on the spot.
            </p>
            <form action={checkOrderNow.bind(null, order.id)} className="mt-3">
              <SubmitButton
                icon={<RefreshCw size={15} />}
                pendingLabel="Checking..."
                size="sm"
              >
                Check with Razorpay
              </SubmitButton>
            </form>
          </div>
        )}
      </FormSection>

      <FormSection
        id="customer"
        title="Customer"
        desc="What they gave at checkout."
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Line label="Email">
            <a
              href={`mailto:${order.buyer.email}`}
              className="font-semibold text-[#c026a0] hover:underline"
            >
              {order.buyer.email}
            </a>
          </Line>
          <Line label="Name">{order.buyer.name || dash}</Line>
          <Line label="Phone">
            {order.buyer.phone ? (
              <a href={`tel:${order.buyer.phone}`} className="hover:underline">
                {order.buyer.phone}
              </a>
            ) : (
              dash
            )}
          </Line>
          <Line label="Country">{countryName(order.buyer.country) || dash}</Line>
          <Line label="Mailing list">
            {order.subscribeOptIn ? (
              <Badge color="green">Opted in at checkout</Badge>
            ) : (
              dash
            )}
          </Line>
          <Line label="Everything they bought">
            <Link
              href={`/admin/customers/${order.buyerId}`}
              className="font-semibold text-[#c026a0] hover:underline"
            >
              Customer history →
            </Link>
          </Line>
        </dl>
      </FormSection>

      <FormSection
        id="delivery"
        title="Delivery"
        desc="The access link this order issued, and whether anything has been downloaded from it."
      >
        {order.status !== "paid" ? (
          <p className="text-sm text-[var(--admin-muted)]">
            Nothing is delivered until the order is paid.
          </p>
        ) : !token ? (
          <p className="text-sm text-[var(--admin-muted)]">
            This order has no access link, which should not happen for a paid
            order. Run the Razorpay check above; it re-delivers anything it
            finds paid.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {revoked && (
              <p className="text-sm font-semibold text-[#dc341e]">
                Access is turned off. The link opens but every download is
                refused.
              </p>
            )}
            <CopyBlock
              command={`${base}/purchases/${token.token}`}
              label="access link"
            />
            <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--admin-muted)]">
              <a
                href={`/purchases/${token.token}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#c026a0] hover:underline"
              >
                Open it <ExternalLink size={14} />
              </a>
              <span>
                {token._count.events === 0
                  ? "Never opened a file from it"
                  : `${token._count.events} download${token._count.events === 1 ? "" : "s"}, last ${fmtAge(token.events[0].createdAt)}`}
              </span>
            </div>
            {includes.length > 0 && (
              <p className="text-sm text-[var(--admin-muted)]">
                Bundle, delivering: {includes.join(", ")}.
              </p>
            )}

            {/* The two support moves: send the email again, or take the link
                away. Both cover the bumps in the same payment. */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-border)] pt-3">
              <form action={resendReceipt.bind(null, order.id)}>
                <SubmitButton
                  icon={<Mail size={15} />}
                  variant="outline"
                  size="sm"
                  pendingLabel="Sending..."
                >
                  Resend receipt
                </SubmitButton>
              </form>
              {revoked ? (
                <form action={setAccessRevoked.bind(null, order.id, false)}>
                  <SubmitButton
                    icon={<ShieldCheck size={15} />}
                    variant="outline"
                    size="sm"
                    pendingLabel="Restoring..."
                  >
                    Restore access
                  </SubmitButton>
                </form>
              ) : (
                <form action={setAccessRevoked.bind(null, order.id, true)}>
                  <ConfirmButton
                    message="Turn off the access link for this payment? Downloads stop working until you restore it."
                    pendingLabel="Revoking..."
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#dc341e] px-3 py-1.5 text-sm font-semibold text-[#dc341e] hover:bg-[#dc341e]/10"
                  >
                    <ShieldOff size={15} /> Revoke access
                  </ConfirmButton>
                </form>
              )}
            </div>
          </div>
        )}

        {order.childOrders.length > 0 && (
          <div className="border-t border-[var(--admin-border)] pt-4">
            <p className="text-sm font-semibold text-[var(--admin-text)]">
              Order bumps in this payment
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {order.childOrders.map((child) => (
                <li
                  key={child.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] px-3 py-2 text-sm"
                >
                  <Link
                    href={`/admin/sales/${child.id}`}
                    className="font-semibold text-[var(--admin-text)] hover:underline"
                  >
                    {child.product?.name ?? "Deleted product"}
                  </Link>
                  <span className="flex items-center gap-3 text-[var(--admin-muted)]">
                    {formatMoney(child.amount, child.currency as Currency)}
                    {child.downloadTokens[0] && (
                      <a
                        href={`/purchases/${child.downloadTokens[0].token}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-[#c026a0] hover:underline"
                      >
                        Access link <ExternalLink size={13} />
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </FormSection>
    </div>
  );
}
