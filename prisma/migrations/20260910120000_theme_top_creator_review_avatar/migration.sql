-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "avatarUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "verified" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "adminTheme" TEXT NOT NULL DEFAULT 'light',
ADD COLUMN     "heroImages" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "storeTheme" TEXT NOT NULL DEFAULT 'dark',
ADD COLUMN     "topCreator" BOOLEAN NOT NULL DEFAULT false;
