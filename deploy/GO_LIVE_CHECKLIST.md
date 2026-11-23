# Checklist Go-Live Produksi

Pastikan seluruh butir berikut telah diverifikasi dan ditandatangani sebelum membuka akses pelanggan asli dan transaksi nyata.

## A. Keamanan & Isolasi Server
- [ ] Repositori produksi baru bersih tanpa riwayat kredensial/secret lama.
- [ ] Seluruh secret di `deploy/env/.env.production` dibangkitkan baru di server (`chmod 600`), berbeda total dari lingkungan lokal/staging.
- [ ] `MIDTRANS_SETTINGS_KEY`, `HEALTH_DATA_KEYS`, dan `PAYOUT_DATA_KEYS` memakai kunci 32-byte yang saling berbeda.
- [ ] `NODE_ENV=production`, `MIDTRANS_ENV=production`, `ENABLE_SWAGGER=false`, `TRUST_PROXY=1`.
- [ ] Verifikasi `GET https://DOMAIN_STUDIO/api/docs` mengembalikan 404.
- [ ] Verifikasi `GET https://DOMAIN_STUDIO/.env` dan `/.git/config` mengembalikan 404.
- [ ] Container backend & frontend berjalan non-root (`docker compose exec backend id` -> `uid=1000(node)`), read-only rootfs, `cap_drop: ALL`.
- [ ] Port PostgreSQL (5432), backend (3000), dan frontend internal (8080) TIDAK terbuka ke IP publik (cek dengan `ss -tlnp` dan scan eksternal).
- [ ] Firewall UFW hanya membuka 22 (rate-limited), 80, dan 443; SSH login password & root login nonaktif; `fail2ban` aktif.
- [ ] Role DB aplikasi menggunakan `wellness_app` (non-superuser) dan `apply-app-grants.sql` telah dijalankan.
- [ ] Sertifikat HTTPS Let's Encrypt valid, redirect HTTP -> HTTPS aktif, header HSTS, CSP, `X-Frame-Options`, `X-Content-Type-Options` muncul pada respons.
- [ ] Tidak ada akun demo aktif di tabel `app_users`; akun pemilik studio sudah mengganti kata sandi sementara.

## B. Integritas Pembayaran & Alur Bisnis
- [ ] Kredensial Midtrans Production terpasang di panel superadmin dan tombol uji koneksi menunjuk `app.midtrans.com`.
- [ ] Notification URL di dashboard Midtrans Production diarahkan ke `https://DOMAIN_STUDIO/api/v1/webhooks/midtrans`.
- [ ] Uji end-to-end 1 transaksi nyata nominal kecil (booking kelas + verifikasi webhook + status `confirmed` + entri `payment_webhook_logs` valid).
- [ ] Uji pembatalan booking >24 jam mengembalikan dana ke wallet; uji penarikan saldo wallet dengan masking rekening pada peran `finance_reports` vs `finance_payouts`.
- [ ] Uji upload media menerima PNG/JPEG/WebP dan menolak berkas SVG maupun file berekstensi palsu.

## C. Backup, Pemulihan, dan Monitoring
- [ ] Cron `backup-prod.sh` terpasang dan telah menghasilkan 1 arsip `.tar.gz.age` + checksum `.sha256` yang tersalin ke offsite storage.
- [ ] Uji `restore-test.sh` lulus tanpa galat.
- [ ] Monitoring eksternal aktif memantau `https://DOMAIN_STUDIO/api/v1/healthz` dengan alert ke pengelola.

## D. Kepatuhan Hukum & Aset Komersial (Tinjauan Konsultan Hukum)
- [ ] Halaman `/kebijakan-privasi` dan `/syarat-ketentuan` telah ditinjau dan disahkan oleh pengelola & konsultan hukum studio.
- [ ] Seluruh gambar di `frontend/public/images/` telah diganti foto asli milik studio atau aset berlisensi komersial terdokumentasi.
- [ ] Perjanjian kerja sama / lisensi perangkat lunak dan Data Processing Agreement (DPA) antara pengembang dan studio Bali telah ditandatangani.
- [ ] Penanggung jawab insiden data pribadi (kontak DPO/PIC UU PDP) tercatat di `deploy/INCIDENT_RESPONSE_PDP.md`.
- [ ] Berkas `THIRD_PARTY_LICENSES.txt` disertakan dalam arsip legal distribusi.
