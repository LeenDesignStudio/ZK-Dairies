-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN "byUserId" TEXT,
ADD COLUMN "note" TEXT;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_byUserId_fkey" FOREIGN KEY ("byUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
