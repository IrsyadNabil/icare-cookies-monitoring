#!/usr/bin/env bash
set -euo pipefail

OUTPUT_DIR="${1:-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
OUT_FILE="${OUTPUT_DIR}/cookies-${TIMESTAMP}.sql.gz"

mkdir -p "${OUTPUT_DIR}"

echo "Memulai backup database PostgreSQL ke ${OUT_FILE} ..."

if docker compose ps -q db >/dev/null 2>&1 && [ -n "$(docker compose ps -q db)" ]; then
  docker compose exec -T db pg_dump -U cookies -d cookies --clean --if-exists | gzip > "${OUT_FILE}"
elif [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "${DATABASE_URL}" --clean --if-exists | gzip > "${OUT_FILE}"
else
  echo "ERROR: Container Docker 'db' tidak aktif dan DATABASE_URL tidak diatur." >&2
  exit 1
fi

if [ ! -s "${OUT_FILE}" ]; then
  rm -f "${OUT_FILE}"
  echo "ERROR: Backup gagal karena file hasil dump kosong." >&2
  exit 1
fi

echo "Backup selesai: ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"

# Hapus backup lokal yang lebih lama dari RETENTION_DAYS
find "${OUTPUT_DIR}" -name "cookies-*.sql.gz" -type f -mtime +"${RETENTION_DAYS}" -delete
echo "Retensi diterapkan: menyimpan backup ${RETENTION_DAYS} hari terakhir."
