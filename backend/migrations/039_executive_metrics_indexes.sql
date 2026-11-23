-- 039_executive_metrics_indexes.sql
-- Menambahkan indeks komposit untuk mempercepat kueri analitik kokpit eksekutif
-- dan laporan keuangan tanpa full-table scan pada tabel operasional.
-- Dijalankan oleh role wellness_migrator (DDL).

CREATE INDEX IF NOT EXISTS wallet_withdrawals_status_reviewed_idx
  ON wallet_withdrawals (status, reviewed_at DESC);

CREATE INDEX IF NOT EXISTS event_registrations_status_customer_idx
  ON event_registrations (status, customer_id);

CREATE INDEX IF NOT EXISTS class_sessions_local_date_status_idx
  ON class_sessions (local_date, status);

-- Rollback manual (hanya jika diperlukan):
-- DROP INDEX IF EXISTS class_sessions_local_date_status_idx;
-- DROP INDEX IF EXISTS event_registrations_status_customer_idx;
-- DROP INDEX IF EXISTS wallet_withdrawals_status_reviewed_idx;
