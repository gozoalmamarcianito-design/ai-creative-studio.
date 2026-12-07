#!/usr/bin/env bash
# Copia de seguridad de la base de datos (pg_dump) y del almacenamiento local.
#   npm run backup                      # usa DATABASE_URL y STORAGE_DIR de .env
#   BACKUP_DIR=/ruta npm run backup
#   BACKUP_KEEP=14 npm run backup       # nº de copias que se conservan (por defecto 7)
# Restaurar:
#   pg_restore --clean --if-exists -d "$DATABASE_URL" backups/<fecha>/db.dump
#   tar -xzf backups/<fecha>/storage.tar.gz -C "$STORAGE_DIR"
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env ]]; then
  # Carga sólo las variables necesarias, sin ejecutar el archivo.
  while IFS='=' read -r k v; do
    case "$k" in DATABASE_URL|STORAGE_DIR|STORAGE_DRIVER) [[ -z "${!k:-}" ]] && export "$k=${v%\"}" && export "$k=${!k#\"}";; esac
  done < <(grep -E '^(DATABASE_URL|STORAGE_DIR|STORAGE_DRIVER)=' .env || true)
fi
: "${DATABASE_URL:?DATABASE_URL no está definido}"
STORAGE_DIR="${STORAGE_DIR:-./storage}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${BACKUP_KEEP:-7}"

stamp="$(date -u +%Y%m%d-%H%M%S)"
dest="$BACKUP_DIR/$stamp"
mkdir -p "$dest"
chmod 700 "$BACKUP_DIR"

# Prisma admite ?schema=… en la URL; pg_dump no.
pg_url="${DATABASE_URL%%\?*}"
echo "→ Base de datos…"
pg_dump --format=custom --no-owner --file="$dest/db.dump" "$pg_url"

if [[ "${STORAGE_DRIVER:-local}" == "local" && -d "$STORAGE_DIR" ]]; then
  echo "→ Archivos ($STORAGE_DIR)…"
  tar -czf "$dest/storage.tar.gz" -C "$STORAGE_DIR" .
else
  echo "• Almacenamiento S3: usa el versionado/replicación del bucket para respaldar los archivos."
fi

( cd "$dest" && sha256sum ./* > SHA256SUMS )
echo "✔ Copia creada en $dest ($(du -sh "$dest" | cut -f1))"

# Rotación
ls -1d "$BACKUP_DIR"/*/ 2>/dev/null | sort | head -n -"$KEEP" | xargs -r rm -rf
