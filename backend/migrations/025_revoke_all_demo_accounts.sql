-- Migrasi 025: Cabut seluruh akun demo dan hash kredensial terpublikasi.
-- Seluruh akun domain .example.test / .test maupun akun yang masih memakai hash demo
-- dari migrasi 014 atau 018 dinonaktifkan permanen dan seluruh sesinya dicabut.
-- Pembuatan akun pemilik produksi dilakukan terpisah melalui CLI npm run owner:provision.

WITH revoked AS (
  UPDATE app_users
  SET password_hash = 'disabled$' || gen_random_uuid()::text,
      password_change_required = true,
      updated_at = now()
  WHERE lower(email::text) LIKE '%@wellness.example.test'
     OR lower(email::text) LIKE '%@wellness.test'
     OR encode(digest(password_hash, 'sha256'), 'hex') IN (
       'b57b22e4d161066edfb8c8e1075d759dd3aa0b30ea5cbcb415542b36b629eba7',
       'a4dce0faae4323153dbbed9d1710f137825721a413d981effbbc1e8d1f88325a'
     )
  RETURNING id
)
DELETE FROM "session"
WHERE sess->>'userId' IN (SELECT id::text FROM revoked);
