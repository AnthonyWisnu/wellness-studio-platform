-- Migrasi 037 (SEC-F0-02): Bersihkan akun demo warisan migrasi 014 yang sudah nonaktif
-- dan tidak memiliki saldo dompet maupun referensi transaksi/jadwal/audit apa pun.
-- Akun demo yang pernah digunakan dalam riwayat uji/transaksi tetap dibiarkan nonaktif
-- agar keutuhan buku besar dan jejak audit tidak pernah terganggu.

DO $$
DECLARE
  demo_user RECORD;
BEGIN
  FOR demo_user IN
    SELECT u.id
    FROM app_users u
    WHERE (
      lower(u.email::text) LIKE '%@wellness.example.test'
      OR lower(u.email::text) LIKE '%@wellness.test'
    )
      AND u.disabled_at IS NOT NULL
      AND u.password_hash LIKE 'disabled$%'
      AND NOT EXISTS (SELECT 1 FROM wallet_accounts w WHERE w.customer_id = u.id AND w.balance_idr <> 0)
      AND NOT EXISTS (SELECT 1 FROM wallet_entries we WHERE we.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM package_purchases pp WHERE pp.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM wallet_withdrawals ww WHERE ww.customer_id = u.id OR ww.reviewed_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM class_sessions cs WHERE cs.coach_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM schedule_rules sr WHERE sr.coach_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.actor_id = u.id OR al.target_user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM media_assets ma WHERE ma.uploaded_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM attendance_records ar WHERE ar.customer_id = u.id OR ar.recorded_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM attendance_corrections ac WHERE ac.customer_id = u.id OR ac.actor_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM locker_assignments la WHERE la.customer_id = u.id OR la.assigned_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM site_content_versions scv WHERE scv.published_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM lobby_check_ins lci WHERE lci.checked_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM event_registrations er WHERE er.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM event_activities ea WHERE ea.coach_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM user_consents uc WHERE uc.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM health_profiles hp WHERE hp.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM health_profile_revisions hpr WHERE hpr.customer_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM health_snapshots hs WHERE hs.customer_id = u.id)
  LOOP
    BEGIN
      DELETE FROM wallet_accounts WHERE customer_id = demo_user.id AND balance_idr = 0;
      DELETE FROM app_users WHERE id = demo_user.id;
    EXCEPTION
      WHEN foreign_key_violation THEN
        -- Pertahankan akun dalam status nonaktif apabila terdapat referensi tabel lain.
        NULL;
    END;
  END LOOP;
END
$$;
