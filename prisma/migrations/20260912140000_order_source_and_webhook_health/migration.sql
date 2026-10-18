-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "offerDiscountPercent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "offerId" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'direct';

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "lastWebhookAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Order_source_idx" ON "Order"("source");

-- CreateIndex
CREATE INDEX "Order_offerId_idx" ON "Order"("offerId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Upsell"("id") ON DELETE SET NULL ON UPDATE CASCADE;

