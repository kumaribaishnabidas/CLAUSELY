CREATE TYPE "ClauseReviewStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

ALTER TABLE "ContractClause"
ADD COLUMN "reviewStatus" "ClauseReviewStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "reviewedByUserId" TEXT,
ADD COLUMN "reviewedAt" TIMESTAMP(3);
