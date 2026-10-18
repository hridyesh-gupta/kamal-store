-- CreateTable
CREATE TABLE "AdminLogin" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "success" BOOLEAN NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'password',
    "ip" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "AdminLogin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminTotp" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "secretEnc" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminTotp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminLogin_createdAt_idx" ON "AdminLogin"("createdAt");

