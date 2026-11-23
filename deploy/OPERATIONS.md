# Runbook Operasi Harian, Monitoring, Backup, dan Rotasi Kunci

## 1. Backup Terenkripsi Harian & Uji Restore Berkala

### Pembangkitan Kunci Enkripsi Backup (`age`)
Jalankan sekali di mesin aman operator (simpan private key di password manager / brankas offline terpisah dari VPS):

```bash
age-keygen -o wellness-backup.key
# Catat baris 'public key: age1...' untuk dipasang di VPS (AGE_RECIPIENT).
# JANGAN simpan private key wellness-backup.key di server produksi yang sama!
```

### Jadwal Cron Backup di VPS (`crontab -e` user `deploy`)
```cron
# 02:00 WITA (18:00 UTC di server Ubuntu berzona waktu UTC)
0 18 * * * AGE_RECIPIENT=age1... BACKUP_DIR=/var/backups/wellness OFFSITE_RCLONE_REMOTE=r2:wellness-backups HEARTBEAT_URL=https://hc-ping.com/<UUID> /opt/wellness-butique/deploy/scripts/backup-prod.sh >> /var/backups/wellness/backup.log 2>&1
```

### Penyimpanan Offsite (`rclone`) & Uji Restore Bulanan
- Pasang `rclone` di VPS (`sudo apt-get install -y rclone`), lalu jalankan `rclone config` sebagai user `deploy` untuk menautkan bucket object storage terpisah (misalnya Cloudflare R2 / S3-compatible / Google Cloud Storage di region Indonesia/Singapura).
- Ketika variabel `OFFSITE_RCLONE_REMOTE` diisi, `backup-prod.sh` otomatis mengunggah berkas `.tar.gz.age` dan `.sha256` setelah enkripsi selesai, serta dapat membersihkan arsip offsite lama jika `OFFSITE_PRUNE=true` diaktifkan.
- Jika `HEARTBEAT_URL` diisi, skrip mengirim ping ke layanan monitoring cron (mis. Healthchecks.io) hanya setelah backup lokal dan unggah offsite berhasil.
- Minimal **sebulan sekali**, unduh arsip terbaru ke mesin staging/operator dan jalankan uji restore terisolasi:
  ```bash
  AGE_IDENTITY=/path/aman/wellness-backup.key \
  BACKUP_FILE=/path/wellness-backup-YYYYMMDDTHHMMSSZ.tar.gz.age \
  bash deploy/scripts/restore-test.sh
  ```

## 2. Pemantauan (Monitoring) & Peringatan Dini

- **Uptime & Kesehatan**: Pantau `https://DOMAIN_STUDIO/api/v1/healthz` setiap 1 sampai 5 menit menggunakan layanan uptime monitor eksternal (wajib HTTP 200 dengan body `{"status":"ok"}`).
- **Log Aplikasi & Error Rate**:
  ```bash
  docker compose -f deploy/compose.prod.yaml logs -f --tail=200 backend
  ```
  Log ditulis dalam format JSON terstruktur (`timestamp`, `level`, `context`, `message`, `meta.correlationId`). Pantau lonjakan `level: "error"` (HTTP 5xx), kegagalan webhook Midtrans (`invalid_signature`), dan `login_locked`.
- **Pemeriksaan Aktivitas Mencurigakan (Mingguan)**:
  Periksa ringkasan `audit_logs` untuk aksi sensitif (`login_locked`, `update_payment_settings`, `update_staff_permissions`, `midtrans_post_settlement_dispute`, `complete_withdrawal`, `privacy_account_deleted`).
- **Kapasitas Disk & Memori**: Pantau `df -h` (terutama volume `postgres_data`, `media_uploads`, dan `/var/backups/wellness`) dengan peringatan bila penggunaan di atas 80%.

## 3. Prosedur Update & Patching Rutin

- **OS Ubuntu 24.04**: `unattended-upgrades` menangani patch keamanan otomatis; jadwalkan reboot terencana bila `/var/run/reboot-required` muncul.
- **Dependency & Image Docker (Bulanan / Segera saat ada CVE High/Critical)**:
  1. Uji pembaruan paket (`npm audit`, `npm test`, `npm run build:prod`) di cabang staging.
  2. Buat backup sebelum rilis: jalankan `backup-prod.sh`.
  3. Tarik kode baru, bangun ulang image, jalankan migrasi jika ada + `apply-app-grants.sql`, lalu restart layanan.

## 4. Prosedur Rotasi Kunci Enkripsi Tanpa Downtime

1. **Rotasi `HEALTH_DATA_KEYS`**:
   - Tambahkan entri kunci baru ke JSON `HEALTH_DATA_KEYS` sambil mempertahankan kunci lama, ubah `HEALTH_DATA_KEY_ID` ke ID baru, restart backend.
   - Jalankan migrasi re-enkripsi:
     `HEALTH_MIGRATION_APPLY=1 docker compose -f deploy/compose.prod.yaml run --rm backend node dist/scripts/encrypt-health.js`
   - Setelah dry-run mencatat `0 baris perlu migrasi`, kunci lama boleh dihapus pada siklus rotasi berikutnya.
2. **Rotasi `PAYOUT_DATA_KEYS`**:
   - Tambahkan kunci baru di `PAYOUT_DATA_KEYS`, ubah `PAYOUT_DATA_KEY_ID`, restart backend, lalu jalankan:
     `PAYOUT_MIGRATION_APPLY=1 docker compose -f deploy/compose.prod.yaml run --rm backend node dist/scripts/encrypt-payouts.js`
3. **Rotasi `MIDTRANS_SETTINGS_KEYS`**:
   - Atur `MIDTRANS_SETTINGS_KEYS='{"default":"<KUNCI_LAMA>","midtrans-v2":"<KUNCI_BARU>"}'` dan `MIDTRANS_SETTINGS_KEY_ID=midtrans-v2`, restart backend.
   - Simpan ulang pengaturan Midtrans melalui panel superadmin agar baris `payment_settings` terenkripsi dengan `key_id='midtrans-v2'`.
4. **Rotasi `SESSION_SECRET`**:
   - Ganti `SESSION_SECRET` dengan 48+ karakter acak baru dan restart backend (semua pengguna aktif akan diminta login ulang).
