-- Foundations for recovery emails: buyer opt-out, an email ledger that knows
-- about orders, editable templates, and workflow rules.

-- Buyer: its own "stop emailing me", separate from the mailing-list
-- unsubscribe (buyers are not subscribers).
ALTER TABLE "Buyer" ADD COLUMN "emailOptOut" BOOLEAN NOT NULL DEFAULT false;

-- optOutToken is unique and NOT NULL, so existing rows need a value before the
-- constraint can go on. Added nullable, backfilled, then tightened.
ALTER TABLE "Buyer" ADD COLUMN "optOutToken" TEXT;
UPDATE "Buyer" SET "optOutToken" = gen_random_uuid()::text WHERE "optOutToken" IS NULL;
ALTER TABLE "Buyer" ALTER COLUMN "optOutToken" SET NOT NULL;
CREATE UNIQUE INDEX "Buyer_optOutToken_key" ON "Buyer"("optOutToken");

-- EmailEvent: link a send to the order it is about, and mark dry-run rows.
-- The existing (productId, subscriberId) unique never protected buyers, whose
-- subscriberId is always null; (orderId, kind) is the rule that does.
ALTER TABLE "EmailEvent" ADD COLUMN "orderId" TEXT;
ALTER TABLE "EmailEvent" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'sent';
CREATE INDEX "EmailEvent_orderId_idx" ON "EmailEvent"("orderId");
CREATE UNIQUE INDEX "EmailEvent_orderId_kind_key" ON "EmailEvent"("orderId", "kind");
ALTER TABLE "EmailEvent" ADD CONSTRAINT "EmailEvent_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Settings: the automation switches. Off and in dry run by default.
ALTER TABLE "Settings" ADD COLUMN "autoEmailsEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Settings" ADD COLUMN "autoEmailsDryRun" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Settings" ADD COLUMN "autoEmailsDailyCap" INTEGER NOT NULL DEFAULT 40;
ALTER TABLE "Settings" ADD COLUMN "cronLastSeenAt" TIMESTAMP(3);

-- Editable email wording, so changing a sentence never needs a deploy.
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmailTemplate_key_key" ON "EmailTemplate"("key");

-- One row per automation rule: on/off, how long it waits, what it last did.
CREATE TABLE "WorkflowRule" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "delayMinutes" INTEGER NOT NULL DEFAULT 60,
    "templateKey" TEXT NOT NULL DEFAULT '',
    "lastRunAt" TIMESTAMP(3),
    "lastRunNote" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowRule_pkey" PRIMARY KEY ("key")
);
