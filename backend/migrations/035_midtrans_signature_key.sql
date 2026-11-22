-- Memisahkan Signature Secret Key Midtrans dari Server API Key (pembaruan Access Keys Midtrans).
ALTER TABLE payment_settings
  ADD COLUMN IF NOT EXISTS signature_key_nonce bytea,
  ADD COLUMN IF NOT EXISTS signature_key_ciphertext bytea,
  ADD COLUMN IF NOT EXISTS signature_key_tag bytea;

ALTER TABLE payment_settings
  DROP CONSTRAINT IF EXISTS payment_settings_signature_key_tuple_check;

ALTER TABLE payment_settings
  ADD CONSTRAINT payment_settings_signature_key_tuple_check CHECK (
    (signature_key_nonce IS NULL AND signature_key_ciphertext IS NULL AND signature_key_tag IS NULL)
    OR
    (signature_key_nonce IS NOT NULL AND signature_key_ciphertext IS NOT NULL AND signature_key_tag IS NOT NULL)
  );
