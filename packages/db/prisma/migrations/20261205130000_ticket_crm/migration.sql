-- Step 2.7: ticket category, priority, and internal notes.
CREATE TYPE "TicketCategory" AS ENUM ('COMPLAINT', 'DELIVERY', 'BILLING', 'OTHER');
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH');

ALTER TABLE "Ticket" ADD COLUMN "category" "TicketCategory" NOT NULL DEFAULT 'OTHER';
ALTER TABLE "Ticket" ADD COLUMN "priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL';
ALTER TABLE "TicketMessage" ADD COLUMN "internal" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Ticket_customerId_idx" ON "Ticket"("customerId");
