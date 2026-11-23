-- Terapkan hak akses minimal (least privilege) untuk role aplikasi wellness_app.
-- Jalankan dengan akun migrator SETELAH setiap kali menjalankan migrasi SQL baru!

REVOKE ALL ON SCHEMA public FROM wellness_app;
GRANT USAGE ON SCHEMA public TO wellness_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wellness_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wellness_app;

-- Tabel log audit, log webhook pembayaran, bukti persetujuan UU PDP, buku besar dompet,
-- dan riwayat koreksi presensi bersifat append-only untuk aplikasi.
-- Aplikasi TIDAK boleh mengubah (UPDATE) atau menghapus (DELETE) rekaman bukti kepatuhan & ledger.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM wellness_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE payment_webhook_logs FROM wellness_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE user_consents FROM wellness_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE wallet_entries FROM wellness_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE attendance_corrections FROM wellness_app;
REVOKE DELETE, TRUNCATE ON TABLE studio_legal_settings FROM wellness_app;
REVOKE DELETE, TRUNCATE ON TABLE legal_documents FROM wellness_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE legal_document_revisions FROM wellness_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE schema_migrations FROM wellness_app;
GRANT SELECT ON TABLE schema_migrations TO wellness_app;
