-- Riders sign in with a code the first time, then with a 4-digit PIN.
ALTER TABLE "Rider" ADD COLUMN "pinHash" TEXT;
ALTER TABLE "Rider" ADD COLUMN "pinAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Rider" ADD COLUMN "pinLockedUntil" TIMESTAMP(3);
