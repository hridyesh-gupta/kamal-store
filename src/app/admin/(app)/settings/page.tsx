import { getSettings, themeOf, parseHeroImages } from "@/lib/settings";
import { updateSettings } from "@/app/actions/settings-actions";
import { Field, Input, Textarea, Select, CheckboxRow } from "@/components/ui/input";
import { PageHeader, SectionLayout, FormSection } from "@/components/admin/ui";
import { SectionNav } from "@/components/admin/section-nav";
import { BrandImageField } from "@/components/admin/brand-image-field";
import { StickySave } from "@/components/admin/sticky-save";
import { GalleryUploader } from "@/components/admin/gallery-uploader";
import { ThemeToggleField } from "@/components/admin/theme-toggle-field";
import { RichTextEditor } from "@/components/admin/rich-text-editor";

export const metadata = { title: "Settings" };

const NAV = [
  { id: "branding", label: "Branding" },
  { id: "hero", label: "Store hero" },
  { id: "theme", label: "Theme" },
  { id: "dashboard", label: "Dashboard heading" },
  { id: "header", label: "Header rating" },
  { id: "links", label: "Links & socials" },
  { id: "currency", label: "Currency" },
  { id: "contact", label: "Contact details" },
];

export default async function AdminSettingsPage() {
  const s = await getSettings();

  return (
    <div>
      <PageHeader
        title="Store settings"
        subtitle="Branding, hero images, theme, links, currency and contact details."
      />

      <SectionLayout nav={<SectionNav items={NAV} />}>
        {/* Keyed on the save time so the form remounts after every save.
            React resets a form once its action succeeds, and a reset puts each
            field back to its *initial* default — which a <select> never
            updates after mount. So the currency and primary-social dropdowns
            snapped back to the value the page was first loaded with, even
            though the new one was saved and live on the store. */}
        <form
          key={s.updatedAt.getTime()}
          action={updateSettings}
          className="flex flex-col gap-5"
        >
          <FormSection id="branding" title="Branding">
            <Field label="Store name" hint="Used in the browser tab, receipts and SEO.">
              <Input name="storeName" defaultValue={s.storeName} required />
            </Field>
            <BrandImageField
              name="logoUrl"
              label="Logo"
              defaultValue={s.logoUrl}
              hint="Your store's wordmark, shown at the top left of every page in place of the store name. Wide shapes work best. Leave it empty to show the store name as text instead. Not cropped, so your logo keeps its own shape."
            />
            <BrandImageField
              name="avatarUrl"
              label="Avatar"
              defaultValue={s.avatarUrl}
              aspect={1}
              preview="circle"
              hint="Your face or brand mark, shown as a small circle next to your store name on the home page. Cropped to a square, because a circle needs one."
            />
            <Field label="Tagline">
              <Input name="tagline" defaultValue={s.tagline} />
            </Field>
            <Field
              label="Bio"
              hint="The paragraph under your tagline on the store's home page. Formatting shows there; search engines and previews use the plain words."
            >
              <RichTextEditor
                name="bio"
                defaultValue={s.bio}
                placeholder="What you make, and who it's for"
                minHeight={140}
              />
            </Field>
          </FormSection>

          <FormSection
            id="hero"
            title="Store hero images"
            desc="A carousel across the top of your store's home page. Add as many as you like — they rotate with arrows and dots, exactly like a product page's images. It sits on its own above the page: your tagline, bio and products below are unaffected. Leave it empty and the store starts straight at the tagline, as it does now."
          >
            <GalleryUploader
              name="heroImages"
              label="Hero images"
              hint="Shown 16:9 across the full width of the store page. The first image is the one visitors land on."
              aspect={16 / 9}
              heroBadge={false}
              defaultValue={parseHeroImages(s.heroImages)}
            />
          </FormSection>

          <FormSection
            id="theme"
            title="Theme"
            desc="Light or dark, chosen separately for each surface. Your storefront's theme is what visitors see; the admin theme is only for you."
          >
            <Field
              label="Store theme"
              hint="Applied to your public store, product, checkout and policy pages."
            >
              <ThemeToggleField
                name="storeTheme"
                surface="store"
                defaultValue={themeOf(s.storeTheme, "dark")}
              />
            </Field>
            <Field
              label="Admin panel theme"
              hint="Changes as you click. The moon/sun button in the topbar sets the same thing."
            >
              <ThemeToggleField
                name="adminTheme"
                surface="admin"
                defaultValue={themeOf(s.adminTheme, "light")}
              />
            </Field>
          </FormSection>

          <FormSection
            id="dashboard"
            title="Dashboard heading"
            desc="The greeting and line shown at the top of your admin dashboard."
          >
            <Field label="Greeting" hint='e.g. "Good morning" or "Welcome back"'>
              <Input
                name="dashboardGreeting"
                defaultValue={s.dashboardGreeting}
                placeholder="Good morning"
              />
            </Field>
            <Field label="Subtitle">
              <Input
                name="dashboardSubtitle"
                defaultValue={s.dashboardSubtitle}
                placeholder="Here's what's happening with your business."
              />
            </Field>
          </FormSection>

          <FormSection
            id="header"
            title="Header rating line"
            desc="Optional social-proof line shown next to your store name (e.g. “★ 4.8 from 77 verified reviews across 8 products”). Leave the rating blank to hide the line. These are display values you control, they don’t have to match your real review counts."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Rating" hint="e.g. 4.8. Blank hides the line.">
                <Input
                  name="headerRating"
                  defaultValue={s.headerRating}
                  placeholder="4.8"
                />
              </Field>
              <Field label="Verified reviews" hint="Total across all products.">
                <Input
                  name="headerReviewCount"
                  type="number"
                  min={0}
                  defaultValue={s.headerReviewCount || ""}
                  placeholder="77"
                />
              </Field>
              <Field label="Products" hint="How many products the reviews span.">
                <Input
                  name="headerProductCount"
                  type="number"
                  min={0}
                  defaultValue={s.headerProductCount || ""}
                  placeholder="8"
                />
              </Field>
            </div>
            <div className="border-t border-[var(--admin-border)] pt-4">
              <CheckboxRow
                name="topCreator"
                label="Show the top-creator medal next to my store name"
                defaultChecked={s.topCreator}
              />
            </div>
          </FormSection>

          <FormSection id="links" title="Links & socials">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Twitter/X URL">
                <Input name="twitter" defaultValue={s.twitter} />
              </Field>
              <Field label="Instagram URL">
                <Input name="instagram" defaultValue={s.instagram} />
              </Field>
              <Field label="Website URL">
                <Input name="website" defaultValue={s.website} />
              </Field>
            </div>
            <Field
              label="Primary social (shown in header)"
              hint="This handle appears in the header; the others show in the footer."
            >
              <Select name="primarySocial" defaultValue={s.primarySocial}>
                <option value="twitter">X / Twitter</option>
                <option value="instagram">Instagram</option>
                <option value="website">Website</option>
              </Select>
            </Field>
          </FormSection>

          <FormSection id="currency" title="Currency">
            <Field
              label="Default currency"
              hint="Auto uses the visitor's country (India → INR, else USD)."
            >
              <Select name="currencyMode" defaultValue={s.currencyMode}>
                <option value="auto">Auto (by visitor country)</option>
                <option value="inr">Always INR</option>
                <option value="usd">Always USD</option>
              </Select>
            </Field>
          </FormSection>

          <FormSection
            id="contact"
            title="Contact details"
            desc="Shown on your Contact and policy pages. A support email, phone and address help with payment-gateway (Razorpay) approval."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Contact email">
                <Input
                  name="contactEmail"
                  type="email"
                  defaultValue={s.contactEmail}
                  placeholder="contact@yourdomain.com"
                />
              </Field>
              <Field label="Contact phone">
                <Input
                  name="contactPhone"
                  defaultValue={s.contactPhone}
                  placeholder="+91 …"
                />
              </Field>
            </div>
            <Field label="Business address">
              <Textarea
                name="contactAddress"
                rows={2}
                defaultValue={s.contactAddress}
                placeholder="City, State, Country"
              />
            </Field>
          </FormSection>

          <StickySave label="Save settings" pendingLabel="Saving…" />
        </form>
      </SectionLayout>
    </div>
  );
}
