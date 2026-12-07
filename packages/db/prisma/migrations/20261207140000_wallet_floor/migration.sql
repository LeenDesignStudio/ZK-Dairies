-- Wallet debits cannot pass the floor. The check runs while the wallet row is locked.
ALTER TYPE "ChangeSource" ADD VALUE IF NOT EXISTS 'WALLET';

ALTER TABLE "Zone" ADD COLUMN "minBalance" INTEGER NOT NULL DEFAULT 0;

DROP FUNCTION IF EXISTS post_ledger(text, integer, "LedgerType", text, text, text, text, text, text);

CREATE FUNCTION post_ledger(
  p_wallet_id text,
  p_amount integer,
  p_type "LedgerType",
  p_ref_type text,
  p_ref_id text,
  p_created_by text,
  p_approval_id text,
  p_reverses_id text,
  p_idempotency_key text,
  p_floor integer DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  new_id text;
  existing text;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO existing FROM "LedgerEntry" WHERE "idempotencyKey" = p_idempotency_key;
    IF existing IS NOT NULL THEN
      RETURN existing;
    END IF;
  END IF;

  PERFORM 1 FROM "Wallet" WHERE id = p_wallet_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet not found';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO existing FROM "LedgerEntry" WHERE "idempotencyKey" = p_idempotency_key;
    IF existing IS NOT NULL THEN
      RETURN existing;
    END IF;
  END IF;

  IF p_amount < 0 AND p_floor IS NOT NULL AND (SELECT balance FROM "Wallet" WHERE id = p_wallet_id) + p_amount < p_floor THEN
    RAISE EXCEPTION 'Not enough balance';
  END IF;

  new_id := gen_random_uuid()::text;
  INSERT INTO "LedgerEntry" (
    id, "walletId", amount, type, "refType", "refId", "createdBy", "approvalId", "reversesId", "idempotencyKey", "createdAt"
  ) VALUES (
    new_id, p_wallet_id, p_amount, p_type, p_ref_type, p_ref_id, p_created_by, p_approval_id, p_reverses_id, p_idempotency_key, CURRENT_TIMESTAMP
  );

  UPDATE "Wallet"
  SET balance = balance + p_amount, "updatedAt" = CURRENT_TIMESTAMP
  WHERE id = p_wallet_id;

  RETURN new_id;
EXCEPTION
  WHEN unique_violation THEN
    IF p_idempotency_key IS NOT NULL THEN
      SELECT id INTO existing FROM "LedgerEntry" WHERE "idempotencyKey" = p_idempotency_key;
      IF existing IS NOT NULL THEN
        RETURN existing;
      END IF;
    END IF;
    RAISE;
END;
$$;
