CREATE TYPE "ClauseSuggestionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

CREATE TABLE "ClauseAnalysisSuggestion" (
    "id" TEXT NOT NULL,
    "contractVersionId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "matchedEvidence" TEXT NOT NULL,
    "startOffset" INTEGER NOT NULL,
    "endOffset" INTEGER NOT NULL,
    "methodVersion" TEXT NOT NULL,
    "status" "ClauseSuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClauseAnalysisSuggestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClauseAnalysisSuggestion_contractVersionId_sequence_category_key"
ON "ClauseAnalysisSuggestion"("contractVersionId", "sequence", "category");

CREATE INDEX "ClauseAnalysisSuggestion_contractVersionId_status_idx"
ON "ClauseAnalysisSuggestion"("contractVersionId", "status");

ALTER TABLE "ClauseAnalysisSuggestion"
ADD CONSTRAINT "ClauseAnalysisSuggestion_contractVersionId_fkey"
FOREIGN KEY ("contractVersionId") REFERENCES "ContractVersion"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
