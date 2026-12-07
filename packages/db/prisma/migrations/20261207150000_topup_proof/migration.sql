-- Bank-transfer proof lives with the top-up. Gateway callbacks stay in rawCallback.
ALTER TABLE "TopUp" ADD COLUMN "proofKey" TEXT;
