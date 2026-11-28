#!/usr/bin/env bash
# deploy/actualizar.sh
# publica la ultima version de la rama en el servidor: baja los cambios, corre las migraciones nuevas,
# reinstala, compila el frontend y reinicia el backend. Si algo falla se detiene y no deja nada a medias.
# uso (en el servidor):  bash ~/flora-project/deploy/actualizar.sh
set -euo pipefail

cd "$(dirname "$0")/.."
RAMA="${RAMA:-dev}"

echo ">> copia de seguridad antes de actualizar"
(cd backend && bash scripts/backup.sh)

echo ">> bajando cambios de $RAMA"
git fetch origin "$RAMA"
git checkout "$RAMA"
git pull --ff-only origin "$RAMA"

echo ">> migraciones nuevas"
# se lleva la cuenta de las que ya se corrieron en backend/.migraciones-aplicadas
set -a; . backend/.env; set +a
touch backend/.migraciones-aplicadas
for f in backend/src/databases/migrations/*.sql; do
    nombre="$(basename "$f")"
    if ! grep -qx "$nombre" backend/.migraciones-aplicadas; then
        echo "   corriendo $nombre"
        PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -q -f "$f"
        echo "$nombre" >> backend/.migraciones-aplicadas
    fi
done

echo ">> backend"
(cd backend && npm ci --omit=dev && npm test)

echo ">> frontend"
(cd frontend && npm ci && npm run build)

echo ">> reiniciando el backend"
sudo systemctl restart flora-backend
sleep 3
if curl -fsS http://localhost:4000/api/health > /dev/null; then
    echo "Listo: Flora quedó actualizada y respondiendo."
else
    echo "OJO: el backend no responde. Mira el log con: journalctl -u flora-backend -n 50"
    exit 1
fi
