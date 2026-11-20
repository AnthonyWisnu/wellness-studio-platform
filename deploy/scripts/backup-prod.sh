#!/usr/bin/env bash
# Backup terjadwal dan terenkripsi untuk PostgreSQL + berkas media upload produksi.
# Prasyarat di Ubuntu 24.04: docker compose, age (apt install age), rclone (opsional untuk offsite).
#
# Contoh variabel environment cron:
#   BACKUP_DIR=/var/backups/wellness
#   AGE_RECIPIENT=age1xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
#   COMPOSE_FILE=/opt/wellness-butique/deploy/compose.prod.yaml
#   ENV_FILE=/opt/wellness-butique/deploy/env/.env.production
#   RETENTION_DAYS=30
#   OFFSITE_RCLONE_REMOTE=r2:wellness-backups
#   OFFSITE_PRUNE=false
#   HEARTBEAT_URL=https://hc-ping.com/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

set -euo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-/var/backups/wellness}"
COMPOSE_FILE="${COMPOSE_FILE:-/opt/wellness-butique/deploy/compose.prod.yaml}"
ENV_FILE="${ENV_FILE:-/opt/wellness-butique/deploy/env/.env.production}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
AGE_RECIPIENT="${AGE_RECIPIENT:-}"
OFFSITE_RCLONE_REMOTE="${OFFSITE_RCLONE_REMOTE:-}"
OFFSITE_RETENTION_DAYS="${OFFSITE_RETENTION_DAYS:-${RETENTION_DAYS}}"
OFFSITE_PRUNE="${OFFSITE_PRUNE:-false}"
HEARTBEAT_URL="${HEARTBEAT_URL:-}"

if [[ -z "${AGE_RECIPIENT}" ]]; then
  echo "GALAT: AGE_RECIPIENT wajib diisi dengan public key age untuk enkripsi backup." >&2
  exit 1
fi

if ! command -v age >/dev/null 2>&1; then
  echo "GALAT: utilitas 'age' belum terpasang (jalankan: sudo apt-get install -y age)." >&2
  exit 1
fi

if [[ -n "${OFFSITE_RCLONE_REMOTE}" ]] && ! command -v rclone >/dev/null 2>&1; then
  echo "GALAT: OFFSITE_RCLONE_REMOTE disetel tetapi utilitas 'rclone' belum terpasang." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORKDIR="$(mktemp -d)"
trap 'rm -rf "${WORKDIR}"' EXIT

# Muat nama DB dan user migrator tanpa mencetak kredensial ke log
set -a
# shellcheck source=/dev/null
source "${ENV_FILE}"
set +a

DB_NAME="${POSTGRES_DB:-wellness}"
DB_USER="${POSTGRES_ADMIN_USER:-wellness_migrator}"

echo "[$(date -u +%FT%TZ)] Memulai dump PostgreSQL (${DB_NAME})..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T db \
  pg_dump -U "${DB_USER}" -d "${DB_NAME}" --format=custom --no-owner > "${WORKDIR}/db.dump"

echo "[$(date -u +%FT%TZ)] Mengarsipkan media uploads..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend \
  tar -C /var/lib/wellness -cf - uploads > "${WORKDIR}/uploads.tar"

ARCHIVE_PATH="${BACKUP_DIR}/wellness-backup-${TIMESTAMP}.tar.gz.age"
echo "[$(date -u +%FT%TZ)] Mengompresi dan mengenkripsi arsip ke ${ARCHIVE_PATH}..."
tar -C "${WORKDIR}" -czf - db.dump uploads.tar | age -r "${AGE_RECIPIENT}" -o "${ARCHIVE_PATH}"
chmod 600 "${ARCHIVE_PATH}"
sha256sum "${ARCHIVE_PATH}" > "${ARCHIVE_PATH}.sha256"
chmod 600 "${ARCHIVE_PATH}.sha256"

# Hapus arsip lokal lebih lama dari RETENTION_DAYS
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'wellness-backup-*.tar.gz.age*' -mtime "+${RETENTION_DAYS}" -delete

echo "[$(date -u +%FT%TZ)] Backup terenkripsi lokal selesai: ${ARCHIVE_PATH}"

if [[ -n "${OFFSITE_RCLONE_REMOTE}" ]]; then
  REMOTE_TARGET="${OFFSITE_RCLONE_REMOTE%/}"
  echo "[$(date -u +%FT%TZ)] Mengunggah arsip terenkripsi dan checksum ke offsite (${REMOTE_TARGET})..."
  rclone copy "${ARCHIVE_PATH}" "${REMOTE_TARGET}/"
  rclone copy "${ARCHIVE_PATH}.sha256" "${REMOTE_TARGET}/"
  if [[ "${OFFSITE_PRUNE}" == "true" ]]; then
    echo "[$(date -u +%FT%TZ)] Menghapus arsip offsite lebih lama dari ${OFFSITE_RETENTION_DAYS} hari..."
    rclone delete --min-age "${OFFSITE_RETENTION_DAYS}d" "${REMOTE_TARGET}/" --include "wellness-backup-*.tar.gz.age*"
  fi
  echo "[$(date -u +%FT%TZ)] Sinkronisasi offsite selesai."
else
  echo "PERINGATAN: OFFSITE_RCLONE_REMOTE belum disetel; arsip baru tersimpan di disk VPS lokal."
fi

if [[ -n "${HEARTBEAT_URL}" ]]; then
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 10 --retry 2 "${HEARTBEAT_URL}" >/dev/null || \
      echo "PERINGATAN: Gagal mengirim ping heartbeat monitoring backup." >&2
  fi
fi
