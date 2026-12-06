-- Step 3.2: other payments, one cash bag per rider per day, and reminder records.
ALTER TYPE "PaymentMethod" ADD VALUE 'OTHER';

ALTER TABLE "Message" ADD COLUMN "mediaKey" TEXT;

CREATE UNIQUE INDEX "CashCollection_date_riderId_key" ON "CashCollection"("date", "riderId");

CREATE TABLE "PaymentReminder" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "dayOffset" INTEGER NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentReminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentReminder_invoiceId_dayOffset_key" ON "PaymentReminder"("invoiceId", "dayOffset");
ALTER TABLE "PaymentReminder" ADD CONSTRAINT "PaymentReminder_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "StatementSend" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "weekStart" DATE NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StatementSend_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StatementSend_customerId_weekStart_key" ON "StatementSend"("customerId", "weekStart");
ALTER TABLE "StatementSend" ADD CONSTRAINT "StatementSend_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
