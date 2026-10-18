import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Refund & Cancellation Policy" };

export default async function RefundPage() {
  const settings = await getSettings();
  const name = settings.storeName;
  const CONTACT_EMAIL =
    settings.contactEmail || process.env.MAIL_REPLY_TO || "";

  return (
    <>
      <h1>Refund &amp; Cancellation Policy</h1>
      <p className="updated">Last updated: 15 July 2026</p>

      <p>
        We want you to be happy with your purchase from {name}. Because our
        products are digital and delivered instantly, please read this policy
        carefully before buying.
      </p>

      <h2>Digital products</h2>
      <p>
        Our products are downloadable digital goods delivered immediately after
        payment. As a result, once a product has been delivered and/or
        downloaded, it is generally non-refundable. However, we will happily
        review refund requests in the cases below.
      </p>

      <h2>When you are eligible for a refund</h2>
      <ul>
        <li>
          <strong>Non-delivery</strong> - You paid but did not receive access to
          the product and we are unable to deliver it.
        </li>
        <li>
          <strong>Major defect / not as described</strong> - The product is
          significantly different from its description or is unusable, and we are
          unable to resolve the issue.
        </li>
        <li>
          <strong>Duplicate or accidental charge</strong> - You were charged more
          than once for the same order.
        </li>
      </ul>
      <p>
        Eligible refund requests must be made within <strong>7 days</strong> of
        purchase.
      </p>

      <h2>When a refund does not apply</h2>
      <ul>
        <li>Change of mind after the product has been downloaded.</li>
        <li>
          Lack of the skills, software or hardware required to use the product,
          where these are stated on the product page.
        </li>
      </ul>

      <h2>How to request a refund</h2>
      <p>
        Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with your
        order ID and the reason for your request. We review every request fairly
        and will reply within 1–2 business days.
      </p>

      <h2>How refunds are processed</h2>
      <p>
        Approved refunds are issued to your original payment method. Depending on
        your bank or card provider, it may take <strong>5–7 business days</strong>
        {" "}
        for the amount to appear.
      </p>

      <h2>Cancellations</h2>
      <p>
        As products are one-time digital purchases delivered instantly, orders
        cannot be cancelled once delivered. If you believe a charge was made in
        error, contact us before initiating a dispute and we will help resolve
        it.
      </p>
    </>
  );
}
