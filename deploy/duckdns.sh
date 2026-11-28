#!/usr/bin/env bash
# deploy/duckdns.sh
# le recuerda a DuckDNS cual es la IP del servidor (por si Oracle se la cambia al reiniciarlo)
# se deja en el cron cada 5 minutos; el token esta en tu cuenta de duckdns.org
# uso: DUCKDNS_DOMINIO=flora-cafe DUCKDNS_TOKEN=xxxx bash deploy/duckdns.sh
set -euo pipefail
: "${DUCKDNS_DOMINIO:?Falta DUCKDNS_DOMINIO (solo el nombre, sin .duckdns.org)}"
: "${DUCKDNS_TOKEN:?Falta DUCKDNS_TOKEN}"
respuesta="$(curl -fsS "https://www.duckdns.org/update?domains=${DUCKDNS_DOMINIO}&token=${DUCKDNS_TOKEN}&ip=")"
echo "$(date '+%F %T') duckdns: $respuesta"
