#!/usr/bin/env bash
# Copia diaria de la base del tablero (la corre tablero-capital-copia.timer). Quedan 14 días.
# Restaurar: docs/DESPLIEGUE-VPS.md, «Copias de la base».
set -euo pipefail

RAIZ=/srv/tablero-capital
BASE=tablero_capital
ARCHIVO="$RAIZ/copias/$BASE-$(date +%Y%m%d).dump"

sudo -u postgres pg_dump --format=custom --no-owner "$BASE" > "$ARCHIVO.tmp"
mv "$ARCHIVO.tmp" "$ARCHIVO"
chmod 600 "$ARCHIVO"
find "$RAIZ/copias" -name "$BASE-*.dump" -mtime +14 -delete
echo "Copia en $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))."
