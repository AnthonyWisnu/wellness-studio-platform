-- Migrasi 038: Penguatan integritas FK penghapusan data (ON DELETE RESTRICT)
-- dan dukungan soft delete (deleted_at + partial unique index) pada entitas katalog & event.
-- Dijalankan secara eksklusif oleh role wellness_migrator.

-- 1. Tambah kolom soft delete (A1) pada 4 entitas master/event yang direferensikan riwayat transaksi.
ALTER TABLE lockers ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE class_types ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE package_options ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE community_events ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- 2. Ganti full UNIQUE constraint menjadi partial unique index WHERE deleted_at IS NULL
--    agar kode loker, durasi paket, dan slug event dapat dipakai ulang setelah diarsipkan.
DO $$
DECLARE
  con_name text;
BEGIN
  -- lockers(code)
  FOR con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'lockers'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) LIKE '%(code)%'
  LOOP
    EXECUTE format('ALTER TABLE lockers DROP CONSTRAINT %I', con_name);
  END LOOP;

  -- package_options(duration_months)
  FOR con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'package_options'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) LIKE '%(duration_months)%'
  LOOP
    EXECUTE format('ALTER TABLE package_options DROP CONSTRAINT %I', con_name);
  END LOOP;

  -- community_events(slug)
  FOR con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'community_events'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) LIKE '%(slug)%'
  LOOP
    EXECUTE format('ALTER TABLE community_events DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

DROP INDEX IF EXISTS lockers_code_case_insensitive_idx;

CREATE UNIQUE INDEX IF NOT EXISTS lockers_code_active_uidx
  ON lockers (upper(code))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS package_options_duration_active_uidx
  ON package_options (duration_months)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS community_events_slug_active_uidx
  ON community_events (slug)
  WHERE deleted_at IS NULL;

-- Indeks bantu untuk daftar aktif
CREATE INDEX IF NOT EXISTS class_types_active_not_deleted_idx
  ON class_types (active)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS community_events_status_active_idx
  ON community_events (status, start_date DESC)
  WHERE deleted_at IS NULL;

-- 3. Perketat FK berbahaya dari ON DELETE CASCADE / SET NULL menjadi ON DELETE RESTRICT
--    agar data historis event, presensi lobi, dan bukti transfer payout terlindungi di level DB.
DO $$
DECLARE
  fk_name text;
BEGIN
  -- event_activities.event_id -> community_events(id)
  FOR fk_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'event_activities'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%(event_id)%'
  LOOP
    EXECUTE format('ALTER TABLE event_activities DROP CONSTRAINT %I', fk_name);
  END LOOP;

  -- event_registrations.event_id -> community_events(id)
  FOR fk_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'event_registrations'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%(event_id)%'
  LOOP
    EXECUTE format('ALTER TABLE event_registrations DROP CONSTRAINT %I', fk_name);
  END LOOP;

  -- event_registrations.activity_id -> event_activities(id)
  FOR fk_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'event_registrations'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%(activity_id)%'
  LOOP
    EXECUTE format('ALTER TABLE event_registrations DROP CONSTRAINT %I', fk_name);
  END LOOP;

  -- lobby_check_ins.booking_id -> bookings(id)
  FOR fk_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'lobby_check_ins'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%(booking_id)%'
  LOOP
    EXECUTE format('ALTER TABLE lobby_check_ins DROP CONSTRAINT %I', fk_name);
  END LOOP;

  -- wallet_withdrawals.transfer_proof_media_id -> media_assets(id)
  FOR fk_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'wallet_withdrawals'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%(transfer_proof_media_id)%'
  LOOP
    EXECUTE format('ALTER TABLE wallet_withdrawals DROP CONSTRAINT %I', fk_name);
  END LOOP;
END $$;

ALTER TABLE event_activities
  ADD CONSTRAINT event_activities_event_id_fkey
  FOREIGN KEY (event_id) REFERENCES community_events(id) ON DELETE RESTRICT;

ALTER TABLE event_registrations
  ADD CONSTRAINT event_registrations_event_id_fkey
  FOREIGN KEY (event_id) REFERENCES community_events(id) ON DELETE RESTRICT;

ALTER TABLE event_registrations
  ADD CONSTRAINT event_registrations_activity_id_fkey
  FOREIGN KEY (activity_id) REFERENCES event_activities(id) ON DELETE RESTRICT;

ALTER TABLE lobby_check_ins
  ADD CONSTRAINT lobby_check_ins_booking_id_fkey
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT;

ALTER TABLE wallet_withdrawals
  ADD CONSTRAINT wallet_withdrawals_transfer_proof_media_id_fkey
  FOREIGN KEY (transfer_proof_media_id) REFERENCES media_assets(id) ON DELETE RESTRICT;

-- =============================================================================
-- RENCANA ROLLBACK MANUAL (hanya dijalankan jika migrasi perlu dibatalkan
-- sebelum ada duplikasi nilai unik pada baris terarsip):
--   DROP INDEX IF EXISTS lockers_code_active_uidx;
--   DROP INDEX IF EXISTS package_options_duration_active_uidx;
--   DROP INDEX IF EXISTS community_events_slug_active_uidx;
--   DROP INDEX IF EXISTS class_types_active_not_deleted_idx;
--   DROP INDEX IF EXISTS community_events_status_active_idx;
--   ALTER TABLE lockers ADD CONSTRAINT lockers_code_key UNIQUE (code);
--   CREATE UNIQUE INDEX lockers_code_case_insensitive_idx ON lockers (upper(code));
--   ALTER TABLE package_options ADD CONSTRAINT package_options_duration_months_key UNIQUE (duration_months);
--   ALTER TABLE community_events ADD CONSTRAINT community_events_slug_key UNIQUE (slug);
--   ALTER TABLE lockers DROP COLUMN IF EXISTS deleted_at;
--   ALTER TABLE class_types DROP COLUMN IF EXISTS deleted_at;
--   ALTER TABLE package_options DROP COLUMN IF EXISTS deleted_at;
--   ALTER TABLE community_events DROP COLUMN IF EXISTS deleted_at;
-- =============================================================================
