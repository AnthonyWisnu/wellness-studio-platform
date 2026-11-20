-- Migrasi 031 (hardening / DATA-02): Nonaktifkan permanen seluruh akun demo warisan migrasi 014/025
-- agar tidak muncul pada daftar pelatih, metrik instruktur aktif, maupun penugasan sesi produksi.

WITH legacy_demo AS (
  UPDATE app_users
  SET disabled_at = COALESCE(disabled_at, now()),
      updated_at = now()
  WHERE disabled_at IS NULL
    AND (
      lower(email::text) LIKE '%@wellness.example.test'
      OR lower(email::text) LIKE '%@wellness.test'
      OR password_hash LIKE 'disabled$%'
    )
  RETURNING id
)
DELETE FROM "session"
WHERE sess->>'userId' IN (SELECT id::text FROM legacy_demo);
