-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "paymentMethod" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Upsell" ADD COLUMN     "onCheckoutPage" BOOLEAN NOT NULL DEFAULT false;

