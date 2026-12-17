-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum


ALTER TYPE "LeadStatus" ADD VALUE 'CONTACTED';
ALTER TYPE "LeadStatus" ADD VALUE 'CONVERTED';
ALTER TYPE "LeadStatus" ADD VALUE 'NOT_INTERESTED';

-- AlterEnum
ALTER TYPE "TicketStatus" ADD VALUE 'WAITING';

-- AlterEnum


ALTER TYPE "TicketCategory" ADD VALUE 'MISSED_DELIVERY';
ALTER TYPE "TicketCategory" ADD VALUE 'QUALITY';
ALTER TYPE "TicketCategory" ADD VALUE 'RIDER';
ALTER TYPE "TicketCategory" ADD VALUE 'ADDRESS';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "invitedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "ip" TEXT,
ADD COLUMN     "userAgent" TEXT;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "contactEmail" TEXT,
ADD COLUMN     "photoKey" TEXT;

-- AlterTable
ALTER TABLE "FamilyContact" ADD COLUMN     "canReceive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "relation" TEXT;

-- AlterTable
ALTER TABLE "NotifyPref" ADD COLUMN     "topics" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "customerId" TEXT,
ADD COLUMN     "wantedQty" INTEGER,
ADD COLUMN     "wantedSlot" "Slot",
ADD COLUMN     "wantedUnit" TEXT;

-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "category" TEXT,
ADD COLUMN     "imageKey" TEXT,
ADD COLUMN     "inApp" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "reorderAt" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "days" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6, 7]::INTEGER[];

-- AlterTable
ALTER TABLE "Pause" ADD COLUMN     "remind" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Delivery" ADD COLUMN     "failureNote" TEXT;

-- AlterTable
ALTER TABLE "Rider" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "slots" "Slot"[] DEFAULT ARRAY['MORNING', 'EVENING']::"Slot"[];

-- AlterTable
ALTER TABLE "RiderPayout" ADD COLUMN     "bonus" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "deductions" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "number" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "number" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "ReconciliationDay" ADD COLUMN     "receivedById" TEXT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "deliveryId" TEXT,
ADD COLUMN     "number" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "MessageTemplate" ADD COLUMN     "body" TEXT,
ADD COLUMN     "buttons" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'UTILITY',
ADD COLUMN     "lastUsedAt" TIMESTAMP(3),
ADD COLUMN     "metaId" TEXT,
ADD COLUMN     "status" "TemplateStatus" NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "DataRequest" ADD COLUMN     "fileKey" TEXT;

-- AlterTable
ALTER TABLE "Wallet" ADD COLUMN     "autoTopUpBelow" INTEGER,
ADD COLUMN     "autoTopUpMethod" TEXT;

-- AlterTable
ALTER TABLE "TopUp" ADD COLUMN     "reference" TEXT;

-- AlterTable
ALTER TABLE "PromoCode" ADD COLUMN     "maxCredit" INTEGER,
ADD COLUMN     "zoneIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "number" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "RiderDevice" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "model" TEXT,
ADD COLUMN     "platform" TEXT,
ADD COLUMN     "revokedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RiderReport" ADD COLUMN     "category" TEXT;

-- AlterTable
ALTER TABLE "Rating" ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Segment" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "channels" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "pushBody" TEXT,
ADD COLUMN     "templateName" TEXT;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "readAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "GatewaySettlement" ADD COLUMN     "fee" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "BackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordReset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrustedDevice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrustedDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductPrice" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "appliedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DayChange" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "qty" INTEGER NOT NULL,
    "source" "ChangeSource" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DayChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DayChange_subscriptionId_date_key" ON "DayChange"("subscriptionId", "date");

-- AddForeignKey
ALTER TABLE "DayChange" ADD CONSTRAINT "DayChange_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "zoneIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "slots" "Slot"[] DEFAULT ARRAY['MORNING', 'EVENING']::"Slot"[],
    "notify" BOOLEAN NOT NULL DEFAULT false,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BackupCode_codeHash_key" ON "BackupCode"("codeHash");

-- CreateIndex
CREATE INDEX "BackupCode_userId_idx" ON "BackupCode"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordReset_userId_createdAt_idx" ON "PasswordReset"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TrustedDevice_tokenHash_key" ON "TrustedDevice"("tokenHash");

-- CreateIndex
CREATE INDEX "TrustedDevice_userId_idx" ON "TrustedDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductPrice_productId_effectiveFrom_key" ON "ProductPrice"("productId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "Holiday_date_idx" ON "Holiday"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_number_key" ON "Payment"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_number_key" ON "Ticket"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Order_number_key" ON "Order"("number");

-- AddForeignKey
ALTER TABLE "BackupCode" ADD CONSTRAINT "BackupCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustedDevice" ADD CONSTRAINT "TrustedDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPrice" ADD CONSTRAINT "ProductPrice_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Templates that staff already approved keep that state.
UPDATE "MessageTemplate" SET "status" = 'APPROVED' WHERE "approved";

-- One default address for each customer.
UPDATE "Address" SET "isDefault" = true
WHERE "id" IN (SELECT DISTINCT ON ("customerId") "id" FROM "Address" ORDER BY "customerId", ("label" = 'Home') DESC, "id");

-- Holidays move out of the settings list into rows with a name, zones, and slots.
INSERT INTO "Holiday" ("id", "date", "name")
SELECT DISTINCT 'hol_' || entry.day, entry.day::date, 'Holiday'
FROM "Setting" AS setting
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(setting."value") = 'array' THEN setting."value" ELSE '[]'::jsonb END) AS entry(day)
WHERE setting."key" = 'holidays' AND entry.day ~ '^\d{4}-\d{2}-\d{2}$';
