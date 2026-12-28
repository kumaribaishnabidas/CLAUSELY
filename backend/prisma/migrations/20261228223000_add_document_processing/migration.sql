CREATE TYPE "DocumentProcessingStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

ALTER TABLE "ContractVersion"
  ADD COLUMN "extractedText" TEXT,
  ADD COLUMN "processingStatus" "DocumentProcessingStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "processingError" TEXT,
  ADD COLUMN "processedAt" TIMESTAMP(3);

CREATE INDEX "ContractVersion_processingStatus_createdAt_idx"
  ON "ContractVersion"("processingStatus", "createdAt");
