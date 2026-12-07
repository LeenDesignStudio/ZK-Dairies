-- CreateTable
CREATE TABLE "RiderSession" (
    "id" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "replacedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiderSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoadOut" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "counts" JSONB NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoadOut_pkey" PRIMARY KEY ("id")
);

-- CreateEnum
CREATE TYPE "RiderReportKind" AS ENUM ('ISSUE', 'EMERGENCY');

-- CreateTable
CREATE TABLE "RiderReport" (
    "id" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "kind" "RiderReportKind" NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiderReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RiderSession_tokenHash_key" ON "RiderSession"("tokenHash");

-- CreateIndex
CREATE INDEX "RiderSession_riderId_idx" ON "RiderSession"("riderId");

-- CreateIndex
CREATE UNIQUE INDEX "LoadOut_routeId_key" ON "LoadOut"("routeId");

-- CreateIndex
CREATE INDEX "RiderReport_riderId_createdAt_idx" ON "RiderReport"("riderId", "createdAt");

-- AddForeignKey
ALTER TABLE "RiderSession" ADD CONSTRAINT "RiderSession_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "Rider"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadOut" ADD CONSTRAINT "LoadOut_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadOut" ADD CONSTRAINT "LoadOut_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "Rider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiderReport" ADD CONSTRAINT "RiderReport_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "Rider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
