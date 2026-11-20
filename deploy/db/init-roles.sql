-- Inisialisasi role PostgreSQL least-privilege pada pembuatan database pertama kali.
-- Jalankan oleh superuser / POSTGRES_ADMIN_USER (wellness_migrator).
-- PENTING: Ganti password wellness_app dengan kata sandi acak kuat segera setelah container aktif:
--   ALTER ROLE wellness_app WITH PASSWORD '<PASSWORD_ACAK_KUAT>';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wellness_app') THEN
    CREATE ROLE wellness_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION
      PASSWORD 'GANTI_SEGERA_SETELAH_INIT';
  END IF;
END
$$;

-- Cabut izin CREATE dari PUBLIC pada schema public
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO wellness_app;

-- Default privileges agar tabel/sequence baru yang dibuat wellness_migrator bisa dipakai wellness_app
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wellness_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO wellness_app;
