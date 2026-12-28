#!/usr/bin/env bash
set -euo pipefail

BACKUP_FILE="${1:-}"
if [ -z "${BACKUP_FILE}" ] || [ ! -f "${BACKUP_FILE}" ]; then
  echo "Penggunaan: ./scripts/restore-db.sh backups/cookies-YYYYMMDD-HHMMSS.sql.gz" >&2
  exit 1
fi

echo "Memulihkan database PostgreSQL dari ${BACKUP_FILE} ..."

restore_stream() {
  if [[ "${BACKUP_FILE}" == *.gz ]]; then
    gunzip -c "${BACKUP_FILE}"
  else
    cat "${BACKUP_FILE}"
  fi
}

if docker compose ps -q db >/dev/null 2>&1 && [ -n "$(docker compose ps -q db)" ]; then
  restore_stream | docker compose exec -T db psql -U cookies -d cookies -v ON_ERROR_STOP=1
elif [ -n "${DATABASE_URL:-}" ]; then
  restore_stream | psql "${DATABASE_URL}" -v ON_ERROR_STOP=1
else
  echo "ERROR: Container Docker 'db' tidak aktif dan DATABASE_URL tidak diatur." >&2
  exit 1
fi

echo "Pemulihan database selesai dari ${BACKUP_FILE}."
