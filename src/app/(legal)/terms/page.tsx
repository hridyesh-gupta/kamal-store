import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { storeUrl } from "@/lib/mail";

export const metadata: Metadata = { title: "Terms & Conditions" };

export default async function TermsPage() {
  const settings = await getSettings();
  const name = settings.storeName;
  const CONTACT_EMAIL =
    settings.contactEmail || process.env.MAIL_REPLY_TO || "";

  return (
    <>
      <h1>Terms &amp; Conditions</h1>
      <p className="updated">Last updated: 15 July 2026</p>

      <p>
        These Terms &amp; Conditions (&quot;Terms&quot;) govern your access to and
        use of {name} (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;), operated
        at <a href={storeUrl()}>{storeUrl().replace(/^https?:\/\//, "")}</a>. By
        visiting the store, subscribing, or purchasing a product, you agree to be
        bound by these Terms. If you do not agree, please do not use the store.
      </p>

      <h2>1. Products &amp; licence</h2>
      <p>
        We sell digital products (such as templates, presets, guides and
        software). Upon successful payment you receive a personal,
        non-exclusive, non-transferable, revocable licence to use the product for
        your own personal or business use. Unless the product page states
        otherwise, you may not resell, redistribute, sublicense, or publicly share
        the product or its files.
      </p>

      <h2>2. Pricing &amp; payment</h2>
      <p>
        Prices are shown in INR or USD depending on your location and are payable
        in full at checkout. Payments are processed by third-party payment
        providers; we do not store your card details. Applicable taxes may be
        added at checkout. We reserve the right to change prices at any time,
        but changes do not affect orders already completed.
      </p>

      <h2>3. Delivery</h2>
      <p>
        All products are digital and delivered electronically via a download
        link and/or email immediately after payment is confirmed. No physical
        goods are shipped. If you do not receive access, contact us at{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>4. Intellectual property</h2>
      <p>
        All products, content, branding and materials on this store are owned by
        {" "}
        {name} or its licensors and are protected by applicable intellectual
        property laws. Your licence to use a purchased product does not transfer
        any ownership rights to you.
      </p>

      <h2>5. Acceptable use</h2>
      <p>
        You agree not to use the store or products for any unlawful purpose, not
        to attempt to gain unauthorised access to our systems, and not to copy,
        reverse-engineer or resell products except as expressly permitted.
      </p>

      <h2>6. Refunds</h2>
      <p>
        Refunds and cancellations are governed by our{" "}
        <a href="/refund">Refund &amp; Cancellation Policy</a>.
      </p>

      <h2>7. Disclaimer &amp; limitation of liability</h2>
      <p>
        Products are provided &quot;as is&quot; without warranties of any kind.
        To the maximum extent permitted by law, our total liability for any claim
        arising from your use of the store or a product is limited to the amount
        you paid for that product.
      </p>

      <h2>8. Third-party services</h2>
      <p>
        We rely on third-party providers for payments, email and hosting. Your
        use of the store may also be subject to those providers&apos; terms.
      </p>

      <h2>9. Changes to these Terms</h2>
      <p>
        We may update these Terms from time to time. The &quot;Last updated&quot;
        date above reflects the latest revision. Continued use of the store after
        changes constitutes acceptance of the revised Terms.
      </p>

      <h2>10. Governing law</h2>
      <p>
        These Terms are governed by the laws of India, and any disputes are
        subject to the exclusive jurisdiction of the competent courts in India.
      </p>

      <h2>11. Contact</h2>
      <p>
        Questions about these Terms? Email us at{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  );
}
