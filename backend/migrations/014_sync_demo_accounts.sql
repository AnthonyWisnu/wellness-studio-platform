-- Migrasi 014: Sinkronisasi Akun Demo Resmi dan Penyeragaman Kata Sandi
-- Menjamin database lokal memiliki kredensial seragam

-- 1. Pastikan konstrain role siap
ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('superadmin', 'admin', 'coach', 'customer'));

-- 2. Upsert Akun Superadmin
INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
VALUES (
  'superadmin@wellness.example.test',
  'Superadmin Studio',
  'superadmin',
  'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a',
  false,
  ARRAY['front_desk', 'lockers', 'classes_schedule', 'community_events', 'studio_content', 'studio_policy', 'finance_reports', 'finance_payouts', 'staff_management']
)
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    password_change_required = false,
    permissions = EXCLUDED.permissions;

-- 3. Upsert Akun Staf Admin (Finansial)
INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
VALUES (
  'finance@wellness.example.test',
  'Finance Studio',
  'admin',
  'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a',
  false,
  ARRAY['finance_reports', 'finance_payouts']
)
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    password_change_required = false,
    permissions = EXCLUDED.permissions;

-- 4. Upsert Akun Staf Admin (Meja Depan & Loker)
INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
VALUES (
  'admin@wellness.example.test',
  'Admin Studio',
  'admin',
  'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a',
  false,
  ARRAY['front_desk', 'lockers']
)
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    password_change_required = false,
    permissions = EXCLUDED.permissions;

-- 5. Upsert Akun Pelatih
INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
VALUES (
  'nadia@wellness.example.test',
  'Nadia Putri',
  'coach',
  'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a',
  false,
  '{}'
)
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    password_change_required = false;

INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
VALUES (
  'arya@wellness.example.test',
  'Made Arya',
  'coach',
  'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a',
  false,
  '{}'
)
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    password_change_required = false;

-- 6. Upsert Akun Pelanggan (Customer)
INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
VALUES
  ('ayu.lestari@wellness.example.test', 'Ayu Lestari', 'customer', 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a', false, '{}'),
  ('dimas.saputra@wellness.example.test', 'Dimas Saputra', 'customer', 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a', false, '{}'),
  ('lila.mahendra@wellness.example.test', 'Lila Mahendra', 'customer', 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a', false, '{}'),
  ('maya.kirana@wellness.example.test', 'Maya Kirana', 'customer', 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a', false, '{}'),
  ('raka.pratama@wellness.example.test', 'Raka Pratama', 'customer', 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a', false, '{}'),
  ('sinta.dewi@wellness.example.test', 'Sinta Dewi', 'customer', 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a', false, '{}')
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name,
    password_hash = EXCLUDED.password_hash,
    password_change_required = false;

-- 7. Pastikan dompet (wallet_accounts) tersedia untuk pelanggan
INSERT INTO wallet_accounts (customer_id, balance_idr)
SELECT id, 0 FROM app_users WHERE role = 'customer'
ON CONFLICT (customer_id) DO NOTHING;

-- 8. Sinkronkan juga akun seed dasar jika ada (admin@wellness.test / nadia@wellness.test)
UPDATE app_users
SET password_hash = 'scrypt$131072$8$1$48c5ecf4721f23c6f9d7e1f234106321$790fae6c11aa45dfd453052cba6d897f1a4e76bd94751228b07613b4ca49f5f972023fa091039b368990107e2ca070ca7a1ba8a08486eca20e0a813829b8177a',
    password_change_required = false
WHERE email IN ('admin@wellness.test', 'nadia@wellness.test');
