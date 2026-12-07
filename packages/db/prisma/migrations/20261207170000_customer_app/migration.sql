-- A payment PIN, family contacts, and notification choices for the customer app.
ALTER TABLE "Customer" ADD COLUMN "pinHash" TEXT;

CREATE TABLE "FamilyContact" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyContact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FamilyContact_customerId_phone_key" ON "FamilyContact"("customerId", "phone");
CREATE INDEX "FamilyContact_customerId_idx" ON "FamilyContact"("customerId");

ALTER TABLE "FamilyContact" ADD CONSTRAINT "FamilyContact_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "NotifyPref" (
    "customerId" TEXT NOT NULL,
    "push" BOOLEAN NOT NULL DEFAULT true,
    "sms" BOOLEAN NOT NULL DEFAULT true,
    "whatsapp" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "NotifyPref_pkey" PRIMARY KEY ("customerId")
);

ALTER TABLE "NotifyPref" ADD CONSTRAINT "NotifyPref_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
