-- Tahap 8: Integritas transaksi lanjutan, rotasi kunci Midtrans, dan idempotensi penarikan dana.

ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS needs_finance_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_note text;

CREATE INDEX IF NOT EXISTS payment_transactions_review_idx
  ON payment_transactions (needs_finance_review, updated_at DESC)
  WHERE needs_finance_review = true;

ALTER TABLE payment_settings
  ADD COLUMN IF NOT EXISTS key_id text NOT NULL DEFAULT 'default';

ALTER TABLE wallet_withdrawals
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS wallet_withdrawals_idempotency_uidx
  ON wallet_withdrawals (customer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
