#!/usr/bin/env bash
# Uji restore backup terenkripsi ke container PostgreSQL sementara terisolasi.
# Tidak menyentuh database produksi yang sedang berjalan.
#
# Penggunaan:
#   AGE_IDENTITY=/root/.config/age/wellness-backup.key \
#   BACKUP_FILE=/var/backups/wellness/wellness-backup-YYYYMMDDTHHMMSSZ.tar.gz.age \
#   bash deploy/scripts/restore-test.sh

set -euo pipefail
umask 077

AGE_IDENTITY="${AGE_IDENTITY:-}"
BACKUP_FILE="${BACKUP_FILE:-}"

if [[ -z "${AGE_IDENTITY}" || ! -f "${AGE_IDENTITY}" ]]; then
  echo "GALAT: AGE_IDENTITY wajib menunjuk ke berkas private key age." >&2
  exit 1
fi

if [[ -z "${BACKUP_FILE}" || ! -f "${BACKUP_FILE}" ]]; then
  echo "GALAT: BACKUP_FILE wajib menunjuk ke arsip backup .tar.gz.age." >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  echo "Memverifikasi checksum SHA-256 arsip..."
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

WORKDIR="$(mktemp -d)"
CONTAINER_NAME="wellness-restore-verify-$$"
cleanup() {
  docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
  rm -rf "${WORKDIR}"
}
trap cleanup EXIT

echo "Mendekripsi dan mengekstrak arsip backup..."
age -d -i "${AGE_IDENTITY}" "${BACKUP_FILE}" | tar -C "${WORKDIR}" -xzf -

if [[ ! -f "${WORKDIR}/db.dump" || ! -f "${WORKDIR}/uploads.tar" ]]; then
  echo "GALAT: Isi arsip backup tidak lengkap (db.dump atau uploads.tar hilang)." >&2
  exit 1
fi

echo "Menjalankan container PostgreSQL sementara untuk uji restore..."
docker run -d --rm \
  --name "${CONTAINER_NAME}" \
  --network none \
  -e POSTGRES_DB=wellness_verify \
  -e POSTGRES_USER=verifier \
  -e POSTGRES_PASSWORD=verify_only_local_tmp \
  postgres:16.8-alpine >/dev/null

for _ in $(seq 1 30); do
  if docker exec "${CONTAINER_NAME}" pg_isready -U verifier -d wellness_verify >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "Melakukan pg_restore pada database sementara..."
docker exec -i "${CONTAINER_NAME}" pg_restore \
  -U verifier -d wellness_verify --no-owner --exit-on-error < "${WORKDIR}/db.dump"

echo "Memverifikasi integritas tabel inti pasca-restore..."
docker exec "${CONTAINER_NAME}" psql -U verifier -d wellness_verify -c "
SELECT
  (SELECT count(*) FROM schema_migrations) AS migrations,
  (SELECT count(*) FROM app_users) AS users,
  (SELECT count(*) FROM class_sessions) AS sessions,
  (SELECT count(*) FROM bookings) AS bookings,
  (SELECT count(*) FROM payment_transactions) AS payments,
  (SELECT count(*) FROM audit_logs) AS audit_logs;
"

MEDIA_COUNT="$(tar -tf "${WORKDIR}/uploads.tar" | wc -l)"
echo "Jumlah entri arsip media uploads: ${MEDIA_COUNT}"
echo "UJI RESTORE BERHASIL. Container sementara akan dibersihkan otomatis."
