#!/usr/bin/env bash
# copia de seguridad de la base de Flora (y de las fotos de uploads)
# usa los mismos datos del .env del backend; deja los archivos en backend/backups (o en BACKUP_DIR)
# y borra los que tengan mas de KEEP_DAYS dias (por defecto 14)
#
# a mano:            npm run backup          (desde la carpeta backend)
# todos los dias:    crontab -e  y agregar la linea (a las 3 de la mañana):
#   0 3 * * * cd /ruta/a/flora-project/backend && bash scripts/backup.sh >> backups/backup.log 2>&1
#
# para restaurar una copia:
#   gunzip -c backups/flora-AAAA-MM-DD_HHMM.sql.gz | psql -h HOST -U USUARIO -d flora
#   tar -xzf backups/uploads-AAAA-MM-DD_HHMM.tar.gz -C .   (vuelve a dejar la carpeta uploads)
set -euo pipefail

cd "$(dirname "$0")/.."

# se leen las variables del .env sin mostrarlas
if [ -f .env ]; then
    set -a
    # shellcheck disable=SC1091
    . ./.env
    set +a
fi

: "${DB_NAME:?Falta DB_NAME en el .env}"
: "${DB_USER:?Falta DB_USER en el .env}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%F_%H%M)"

# las copias tienen todos los datos (usuarios, ventas, medios de pago): solo las puede leer el usuario del servidor
umask 077
mkdir -p "$BACKUP_DIR"

# la contraseña va por variable de entorno para que no quede en el historial ni en la lista de procesos
export PGPASSWORD="${DB_PASSWORD:-}"
pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges \
    | gzip > "$BACKUP_DIR/flora-$STAMP.sql.gz"
unset PGPASSWORD

# las fotos de usuarios, menu e inventario no estan en la base, se guardan aparte
if [ -d uploads ]; then
    tar -czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" uploads
fi

# se borran las copias viejas para no llenar el disco
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'flora-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete

echo "$(date '+%F %T') copia lista: $BACKUP_DIR/flora-$STAMP.sql.gz"
