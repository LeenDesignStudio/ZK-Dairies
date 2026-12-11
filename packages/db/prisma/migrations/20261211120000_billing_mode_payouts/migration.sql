CREATE TYPE "BillingMode" AS ENUM ('INVOICE', 'WALLET');

ALTER TABLE "Customer" ADD COLUMN "billing_mode" "BillingMode" NOT NULL DEFAULT 'INVOICE';

CREATE TABLE "WalletStatement" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "total" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WalletStatement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WalletStatementLine" (
  "id" TEXT NOT NULL,
  "statementId" TEXT NOT NULL,
  "deliveryId" TEXT,
  "description" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  CONSTRAINT "WalletStatementLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WalletStatement_customerId_periodStart_periodEnd_key" ON "WalletStatement"("customerId", "periodStart", "periodEnd");
CREATE INDEX "WalletStatementLine_statementId_idx" ON "WalletStatementLine"("statementId");

ALTER TABLE "WalletStatement" ADD CONSTRAINT "WalletStatement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WalletStatementLine" ADD CONSTRAINT "WalletStatementLine_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "WalletStatement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TYPE "PayoutStatus" AS ENUM ('OPEN', 'PAID');

ALTER TABLE "Rider" ADD COLUMN "payoutRatePaisa" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "RiderPayout" (
  "id" TEXT NOT NULL,
  "riderId" TEXT NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "deliveries" INTEGER NOT NULL,
  "ratePaisa" INTEGER NOT NULL,
  "amount" INTEGER NOT NULL,
  "status" "PayoutStatus" NOT NULL DEFAULT 'OPEN',
  "paidAt" TIMESTAMP(3),
  "paidBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RiderPayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RiderPayout_riderId_periodStart_periodEnd_key" ON "RiderPayout"("riderId", "periodStart", "periodEnd");
CREATE INDEX "RiderPayout_periodStart_periodEnd_idx" ON "RiderPayout"("periodStart", "periodEnd");

ALTER TABLE "RiderPayout" ADD CONSTRAINT "RiderPayout_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "Rider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
