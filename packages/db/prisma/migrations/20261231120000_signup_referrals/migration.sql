-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "referralCode" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "discount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ReferralRate" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "perUnit" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ReferralRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignupReferral" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "refereeId" TEXT NOT NULL,
    "friendAmount" INTEGER,
    "friendAppliedAt" TIMESTAMP(3),
    "friendRefType" TEXT,
    "friendRefId" TEXT,
    "referrerAmount" INTEGER,
    "referrerAppliedAt" TIMESTAMP(3),
    "referrerRefType" TEXT,
    "referrerRefId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignupReferral_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReferralRate_productId_key" ON "ReferralRate"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "SignupReferral_refereeId_key" ON "SignupReferral"("refereeId");

-- CreateIndex
CREATE INDEX "SignupReferral_referrerId_friendAppliedAt_referrerAppliedAt_idx" ON "SignupReferral"("referrerId", "friendAppliedAt", "referrerAppliedAt");

-- CreateIndex
CREATE INDEX "SignupReferral_friendRefType_friendRefId_idx" ON "SignupReferral"("friendRefType", "friendRefId");

-- CreateIndex
CREATE INDEX "SignupReferral_referrerRefType_referrerRefId_idx" ON "SignupReferral"("referrerRefType", "referrerRefId");

-- Backfill: every existing customer gets a code. The series is tied to the row, so each row draws its own code.
UPDATE "Customer" SET "referralCode" = (
  SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  FROM generate_series(1, 8 + 0 * length("Customer"."id"))
)
WHERE "referralCode" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_referralCode_key" ON "Customer"("referralCode");

-- AddForeignKey
ALTER TABLE "ReferralRate" ADD CONSTRAINT "ReferralRate_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupReferral" ADD CONSTRAINT "SignupReferral_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupReferral" ADD CONSTRAINT "SignupReferral_refereeId_fkey" FOREIGN KEY ("refereeId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

