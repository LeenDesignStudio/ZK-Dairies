-- The promo chosen at checkout, a shared device id, and the reward review queue.
ALTER TABLE "TopUp" ADD COLUMN "promoCode" TEXT;

ALTER TABLE "DeviceToken" ADD COLUMN "deviceId" TEXT;
CREATE INDEX "DeviceToken_deviceId_idx" ON "DeviceToken"("deviceId");

CREATE UNIQUE INDEX "PromoRedemption_topUpId_key" ON "PromoRedemption"("topUpId");

CREATE TYPE "RewardStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "RewardReview" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RewardStatus" NOT NULL DEFAULT 'PENDING',
    "refType" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "decidedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "RewardReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RewardReview_idempotencyKey_key" ON "RewardReview"("idempotencyKey");
CREATE INDEX "RewardReview_status_createdAt_idx" ON "RewardReview"("status", "createdAt");
CREATE INDEX "RewardReview_customerId_createdAt_idx" ON "RewardReview"("customerId", "createdAt");

ALTER TABLE "RewardReview" ADD CONSTRAINT "RewardReview_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
