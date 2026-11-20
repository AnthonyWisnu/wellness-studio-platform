-- Tahap 9: Kepatuhan teknis UU PDP (persetujuan eksplisit, hak subjek data, retensi data kesehatan).

CREATE TABLE IF NOT EXISTS user_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  guest_email citext,
  document_type text NOT NULL CHECK (document_type IN ('terms', 'privacy', 'health_data')),
  document_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text
);

CREATE INDEX IF NOT EXISTS user_consents_user_idx
  ON user_consents (user_id, accepted_at DESC);

CREATE INDEX IF NOT EXISTS user_consents_email_idx
  ON user_consents (guest_email, accepted_at DESC);

ALTER TABLE health_profiles
  ADD COLUMN IF NOT EXISTS consent_version text NOT NULL DEFAULT '2026-11-v1';

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;
