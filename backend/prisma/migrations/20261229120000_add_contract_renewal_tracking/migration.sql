ALTER TABLE "Contract"
  ADD COLUMN "expiryDate" DATE,
  ADD COLUMN "renewalDate" DATE,
  ADD COLUMN "noticePeriodDays" INTEGER;

ALTER TABLE "Contract"
  ADD CONSTRAINT "Contract_noticePeriodDays_check"
  CHECK ("noticePeriodDays" IS NULL OR ("noticePeriodDays" >= 0 AND "noticePeriodDays" <= 3650));

CREATE INDEX "Contract_expiryDate_idx" ON "Contract"("expiryDate");
