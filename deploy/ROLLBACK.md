# Prosedur Rollback Darurat

Gunakan panduan ini apabila rilis terbaru memicu error 5xx meluas, kegagalan pembayaran, atau regresi kritis di produksi.

## 1. Tagging Sebelum Rilis (Wajib Sebelum Setiap Deploy)

Sebelum membangun image rilis baru, tandai image stabil saat ini agar rollback berjalan dalam hitungan detik:

```bash
docker tag wellness-studio-backend:latest wellness-studio-backend:prev-stable
docker tag wellness-studio-frontend:latest wellness-studio-frontend:prev-stable
```

Dan selalu buat snapshot backup terenkripsi sebelum menjalankan migrasi database baru (`backup-prod.sh`).

## 2. Rollback Cepat Aplikasi (Tanpa Perubahan Skema Merusak)

Jika migrasi bersifat aditif (hanya menambah kolom/tabel yang kompatibel mundur):

```bash
cd /opt/wellness-butique
git checkout <COMMIT_STABIL_SEBELUMNYA>
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production up -d --build
```

Atau kembalikan langsung tag image sebelumnya bila masih tersimpan lokal:

```bash
docker tag wellness-studio-backend:prev-stable wellness-studio-backend:latest
docker tag wellness-studio-frontend:prev-stable wellness-studio-frontend:latest
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production up -d --no-build
```

Verifikasi segera:

```bash
curl -fsS http://127.0.0.1:3000/api/v1/healthz
docker compose -f deploy/compose.prod.yaml logs --tail=100 backend
```

## 3. Rollback Penuh Database + Media (Jika Migrasi / Data Rusak)

1. Hentikan container `backend` agar tidak ada transaksi baru yang masuk saat restore:
   ```bash
   docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production stop backend
   ```
2. Dekripsi backup terenkripsi terakhir sebelum rilis di direktori aman sementara:
   ```bash
   WORKDIR="$(mktemp -d)"
   age -d -i /path/aman/wellness-backup.key /var/backups/wellness/<ARSIP_BACKUP>.tar.gz.age | tar -C "${WORKDIR}" -xzf -
   ```
3. Restore database ke status sebelum rilis menggunakan `wellness_migrator`:
   ```bash
   docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production exec -T db \
     pg_restore -U wellness_migrator -d wellness --clean --if-exists --no-owner --exit-on-error < "${WORKDIR}/db.dump"
   docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production exec -T db \
     psql -U wellness_migrator -d wellness < deploy/db/apply-app-grants.sql
   ```
4. Jika berkas media ikut terpengaruh, pulihkan `uploads.tar` ke volume `media_uploads`.
5. Hapus `${WORKDIR}` secara aman, kembalikan container `backend` versi stabil, lalu uji `healthz` dan alur login/booking/webhook.
6. Rekonsiliasi transaksi Midtrans yang mungkin terjadi selama jendela insiden melalui dashboard Midtrans dan endpoint sinkronisasi status order.
