-- Migrasi 026: Log permanen notifikasi webhook Midtrans untuk audit dan rekonsiliasi.
-- Tidak menyimpan Server Key maupun signature mentah; mencatat status validasi dan ID korelasi.

CREATE TABLE IF NOT EXISTS payment_webhook_logs (
  id bigserial PRIMARY KEY,
  order_id text,
  transaction_status text,
  status_code text,
  gross_amount text,
  signature_valid boolean NOT NULL,
  outcome text NOT NULL,
  http_status integer NOT NULL,
  correlation_id text,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_logs_order
  ON payment_webhook_logs (order_id, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_logs_received
  ON payment_webhook_logs (received_at DESC);
