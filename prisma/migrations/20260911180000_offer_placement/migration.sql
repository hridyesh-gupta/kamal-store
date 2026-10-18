-- AlterTable
ALTER TABLE "Upsell" ADD COLUMN     "onProductPage" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "onPurchasePage" BOOLEAN NOT NULL DEFAULT false;


-- Backfill: every existing offer keeps showing exactly where it shows today —
-- upsells on the product page, cross-sells on the purchase page. Order bumps
-- ignore both columns.
UPDATE "Upsell" SET "onProductPage" = true WHERE "type" = 'upsell';
UPDATE "Upsell" SET "onPurchasePage" = true WHERE "type" = 'cross_sell';
