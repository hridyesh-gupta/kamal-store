import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Privacy Policy" };

export default async function PrivacyPage() {
  const settings = await getSettings();
  const name = settings.storeName;
  const CONTACT_EMAIL =
    settings.contactEmail || process.env.MAIL_REPLY_TO || "";

  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="updated">Last updated: 15 July 2026</p>

      <p>
        This Privacy Policy explains how {name} (&quot;we&quot;, &quot;us&quot;)
        collects, uses and protects your information when you use our store. We
        collect only what we need to run the store and deliver your purchases.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>
          <strong>Email address</strong> - When you subscribe to updates or make
          a purchase.
        </li>
        <li>
          <strong>Order details</strong> - The products you buy and the amount
          paid.
        </li>
        <li>
          <strong>Payment information</strong> - Handled entirely by our payment
          providers. We never see or store your full card details.
        </li>
        <li>
          <strong>Usage data</strong> - Basic, largely anonymous analytics such
          as page visits, to understand and improve the store.
        </li>
      </ul>

      <h2>How we use your information</h2>
      <ul>
        <li>To deliver the products you purchase and provide access/downloads.</li>
        <li>
          To send you a welcome email and, if you subscribe, occasional emails
          about new products and offers. Every email includes an unsubscribe link.
        </li>
        <li>To process payments, refunds and support requests.</li>
        <li>To operate, secure and improve the store.</li>
      </ul>

      <h2>Who we share it with</h2>
      <p>
        We do not sell your personal data. We share it only with trusted service
        providers that help us run the store, including our payment processors,
        our email delivery provider, and our cloud hosting and database
        providers - each only to the extent needed to perform their service.
      </p>

      <h2>Cookies</h2>
      <p>
        We use a small number of cookies for essential functionality. For
        example, remembering your preferred currency and keeping the admin
        session secure. We do not use them for cross-site advertising.
      </p>

      <h2>Data retention &amp; security</h2>
      <p>
        We keep your information only as long as necessary to provide our
        services and meet legal obligations, and we take reasonable measures to
        protect it. No method of transmission or storage is 100% secure, but we
        work to safeguard your data.
      </p>

      <h2>Your rights</h2>
      <p>
        You may request access to, correction of, or deletion of your personal
        data, and you can unsubscribe from marketing emails at any time using the
        link in any email or by contacting us.
      </p>

      <h2>Contact</h2>
      <p>
        For any privacy questions or requests, email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  );
}
