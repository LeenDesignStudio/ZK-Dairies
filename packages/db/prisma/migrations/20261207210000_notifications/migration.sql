ALTER TABLE "Campaign" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'MESSAGE';
ALTER TABLE "Campaign" ADD COLUMN "sendAt" TIMESTAMP(3);

ALTER TABLE "Notification" ADD COLUMN "channel" TEXT;
ALTER TABLE "Notification" ADD COLUMN "event" TEXT;

CREATE INDEX "Notification_status_createdAt_idx" ON "Notification"("status", "createdAt");
