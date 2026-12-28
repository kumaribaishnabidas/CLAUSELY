CREATE TABLE "ContractClause" (
    "id" TEXT NOT NULL,
    "contractVersionId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "startOffset" INTEGER NOT NULL,
    "endOffset" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'UNCLASSIFIED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractClause_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContractClause_contractVersionId_sequence_key"
ON "ContractClause"("contractVersionId", "sequence");

CREATE INDEX "ContractClause_contractVersionId_startOffset_idx"
ON "ContractClause"("contractVersionId", "startOffset");

CREATE INDEX "ContractClause_category_idx"
ON "ContractClause"("category");

ALTER TABLE "ContractClause"
ADD CONSTRAINT "ContractClause_contractVersionId_fkey"
FOREIGN KEY ("contractVersionId") REFERENCES "ContractVersion"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
