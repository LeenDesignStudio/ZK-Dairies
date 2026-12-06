-- Step 3.3: cash handed over, and the reason for a variance.
ALTER TABLE "ReconciliationDay" ADD COLUMN "handedAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ReconciliationDay" ADD COLUMN "reason" TEXT;
