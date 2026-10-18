import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { storeUrl } from "@/lib/mail";

export const metadata: Metadata = { title: "Contact Us" };

export default async function ContactPage() {
  const settings = await getSettings();
  const name = settings.storeName;
  const CONTACT_EMAIL =
    settings.contactEmail || process.env.MAIL_REPLY_TO || "";
  const CONTACT_PHONE = settings.contactPhone;
  const CONTACT_ADDRESS = settings.contactAddress;

  return (
    <>
      <h1>Contact Us</h1>
      <p className="updated">Last updated: 15 July 2026</p>

      <p>
        Have a question about a product, your order, or a refund? We&apos;re happy
        to help and usually reply within 1–2 business days.
      </p>

      <h2>Get in touch</h2>
      <ul>
        <li>
          <strong>Business:</strong> {name}
        </li>
        <li>
          <strong>Email:</strong>{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </li>
        {CONTACT_PHONE && (
          <li>
            <strong>Phone:</strong> {CONTACT_PHONE}
          </li>
        )}
        {CONTACT_ADDRESS && (
          <li>
            <strong>Address:</strong> {CONTACT_ADDRESS}
          </li>
        )}
        <li>
          <strong>Website:</strong>{" "}
          <a href={storeUrl()}>{storeUrl().replace(/^https?:\/\//, "")}</a>
        </li>
      </ul>

      <p>
        For the fastest response, email us at{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with your order ID
        (if any) and a short description of how we can help.
      </p>
    </>
  );
}
