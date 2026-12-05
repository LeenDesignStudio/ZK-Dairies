ALTER TABLE "StockMovement" ADD COLUMN "date" DATE;

UPDATE "StockMovement" SET "date" = ("createdAt" AT TIME ZONE 'UTC')::date WHERE "date" IS NULL;

ALTER TABLE "StockMovement" ALTER COLUMN "date" SET NOT NULL;

CREATE INDEX "StockMovement_productId_date_idx" ON "StockMovement"("productId", "date");
