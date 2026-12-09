#!/bin/bash
#
# El respaldo diario del Tablero de Capital Humano, en la VPS (D-011). Calcado de
# respaldo-sanmiguelino.sh. preparar-servidor.sh lo instala en /usr/local/bin y lo corre
# /etc/cron.d/respaldo-tablero-capital a las 8:30.
#
# QUÉ COPIA
#   · la base "tablero_capital" entera, con pg_dump en formato propio;
#   · la configuración que no está en git (.env, certificado de Civitas, pm2, nginx, cron).
#
# QUÉ FALTA: copia fuera del servidor (si se pierde el servidor, se pierden también estas
# copias) y aviso si falla (queda en respaldo.log y en estado).
#
# Hay claves (.env): todo queda sólo para root.
umask 077
set -o pipefail
DESTINO=/srv/respaldos/tablero-capital
BASE=tablero_capital
CONSERVAR=14
MINIMO_BYTES=20000
PG=/usr/lib/postgresql/16/bin
marca=$(date +%Y%m%d-%H%M)
mkdir -p "$DESTINO"
registro="$DESTINO/respaldo.log"
decir() { echo "[$(date +'%F %T')] $*" | tee -a "$registro"; }
fallar() { decir "FALLÓ: $1"; echo "fallo $(date +%F\ %T): $1" > "$DESTINO/estado"; exit 1; }
decir "empieza el respaldo $marca"

# 1. La base
copia="$DESTINO/$BASE-$marca.dump"
sudo -u postgres "$PG/pg_dump" -Fc -d "$BASE" > "$copia" 2>>"$registro" || fallar "pg_dump no terminó"
tamano=$(stat -c%s "$copia")
[ "$tamano" -ge "$MINIMO_BYTES" ] || fallar "la copia de la base quedó en $tamano bytes"
"$PG/pg_restore" --list "$copia" > /dev/null 2>>"$registro" || fallar "la copia de la base no se puede leer"
# Solo conteos: nunca datos de agentes en el registro.
resumen=$(sudo -u postgres psql -X -d "$BASE" -Atc \
  "select (select count(*) from cortes) || ' cortes, ' || (select count(*) from agentes_corte) || ' filas de agentes, ' || (select count(*) from movimientos) || ' movimientos'" 2>>"$registro") \
  || fallar "no pude leer el resumen de la base"
decir "base: $(basename "$copia"), $(du -h "$copia" | cut -f1), $resumen"

# 2. La configuración que no está en git
config=()
for f in srv/tablero-capital/compartido/.env srv/tablero-capital/compartido/civitas.pem \
         srv/tablero-capital/ecosystem.config.js srv/tablero-capital/.pm2/dump.pm2 \
         etc/systemd/system/pm2-tablerocapital.service etc/nginx/sites-available/tablero-capital \
         etc/nginx/tablero-capital.htpasswd etc/cron.d/respaldo-tablero-capital \
         etc/cron.d/sincronizar-tablero-capital usr/local/bin/respaldo-tablero-capital.sh; do
  [ -e "/$f" ] && config+=("$f")
done
tar czf "$DESTINO/config-$marca.tar.gz" -C / "${config[@]}" 2>>"$registro" || fallar "no pude guardar la configuración"

# 3. Retención: las 14 más nuevas, nunca la última
ls -1t "$DESTINO"/$BASE-*.dump 2>/dev/null | tail -n +$((CONSERVAR + 1)) | xargs -r rm -f
ls -1t "$DESTINO"/config-*.tar.gz 2>/dev/null | tail -n +$((CONSERVAR + 1)) | xargs -r rm -f

decir "listo: $resumen, sin copia fuera del servidor"
echo "ok $(date +%F\ %T) $(basename "$copia") $(du -h "$copia" | cut -f1) · $resumen · sin copia fuera del servidor" > "$DESTINO/estado"

# Cómo se restaura:
#   sudo -u tablerocapital -H bash -c 'PM2_HOME=/srv/tablero-capital/.pm2 pm2 stop tablero-capital'
#   sudo -u postgres dropdb --if-exists tablero_capital && sudo -u postgres createdb -O tablerocapital tablero_capital
#   sudo -u postgres /usr/lib/postgresql/16/bin/pg_restore -d tablero_capital --role=tablerocapital --no-owner \
#     < /srv/respaldos/tablero-capital/tablero_capital-AAAAMMDD-HHMM.dump
#   tar xzf /srv/respaldos/tablero-capital/config-AAAAMMDD-HHMM.tar.gz -C /
#   sudo -u tablerocapital -H bash -c 'PM2_HOME=/srv/tablero-capital/.pm2 pm2 start tablero-capital'
