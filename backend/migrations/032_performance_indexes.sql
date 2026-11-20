-- Migrasi 032: Indeks performa untuk sweep kedaluwarsa, laporan keuangan, jadwal harian, dan akun aktif (PERF-06).
-- Seluruh indeks bersifat aditif dan idempoten (IF NOT EXISTS).

CREATE INDEX IF NOT EXISTS bookings_pending_hold_expires_idx
  ON bookings (hold_expires_at)
  WHERE status = 'pending_payment';

CREATE INDEX IF NOT EXISTS bookings_created_desc_idx
  ON bookings (created_at DESC);

CREATE INDEX IF NOT EXISTS payment_transactions_status_created_idx
  ON payment_transactions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS class_sessions_local_date_starts_idx
  ON class_sessions (local_date, starts_at);

CREATE INDEX IF NOT EXISTS app_users_active_role_idx
  ON app_users (role)
  WHERE disabled_at IS NULL;
