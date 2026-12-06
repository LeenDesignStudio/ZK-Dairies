-- Step 3.1: price at delivery, invoice kind, and approved adjustments.
ALTER TABLE "Delivery" ADD COLUMN "unitPrice" INTEGER;

CREATE TYPE "InvoiceKind" AS ENUM ('INVOICE', 'CREDIT_NOTE');
CREATE TYPE "AdjustmentType" AS ENUM ('CREDIT', 'DEBIT');

ALTER TABLE "Invoice" ADD COLUMN "kind" "InvoiceKind" NOT NULL DEFAULT 'INVOICE';
ALTER TABLE "Invoice" ADD COLUMN "carryForward" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN "issuedAt" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "storageKey" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "carriedAt" TIMESTAMP(3);

CREATE INDEX "Invoice_customerId_periodStart_periodEnd_idx" ON "Invoice"("customerId", "periodStart", "periodEnd");

CREATE TABLE "BillingAdjustment" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "type" "AdjustmentType" NOT NULL,
  "amount" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "approved" BOOLEAN NOT NULL DEFAULT false,
  "invoiceId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BillingAdjustment_customerId_idx" ON "BillingAdjustment"("customerId");
ALTER TABLE "BillingAdjustment" ADD CONSTRAINT "BillingAdjustment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BillingAdjustment" ADD CONSTRAINT "BillingAdjustment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
