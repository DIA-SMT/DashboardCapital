#!/usr/bin/env bash
# Tablero de Capital Humano en la VPS de la Dirección (D-011). Una sola vez, como root.
# Idempotente: se puede volver a correr. No toca nginx (docs/DESPLIEGUE-VPS.md).
#   bash preparar-servidor.sh
#
# Hace: usuario del sistema, carpetas, Postgres local con su base y usuario, el .env con la
# conexión (contraseña generada acá, nunca sale de la VPS), pm2 con su servicio, y los timers de
# sincronización y de copia de la base.
set -euo pipefail

PROYECTO=tablero-capital
USUARIO=tablerocapital
BASE=tablero_capital
PUERTO=3024
RAIZ=/srv/$PROYECTO
AQUI=$(cd "$(dirname "$0")" && pwd)

# Node 22.18 o más nuevo: los scripts importan .ts directo (type stripping).
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=18)?0:1)' \
  || { echo "Hace falta Node 22.18 o más nuevo (hay $(node -v))."; exit 1; }
command -v pm2 >/dev/null || { echo "Falta pm2 (npm i -g pm2)."; exit 1; }
if ss -ltn "sport = :$PUERTO" | grep -q LISTEN && ! pgrep -u "$USUARIO" -f "next start" >/dev/null; then
  echo "El puerto $PUERTO ya lo usa otra app. Cambialo en preparar-servidor.sh, desplegar.sh, ecosystem.config.js y nginx-tablero-capital-proxy.conf."
  exit 1
fi

if ! id "$USUARIO" >/dev/null 2>&1; then
  useradd --system --home-dir "$RAIZ" --create-home --shell /bin/bash "$USUARIO"
fi
mkdir -p "$RAIZ"/{versiones,compartido,registros,copias}
chown "$USUARIO:$USUARIO" "$RAIZ" "$RAIZ"/{versiones,compartido,registros,copias}
# 751: nginx (www-data) tiene que poder atravesarla para servir .next/static. Con 750, los estáticos dan 403.
chmod 751 "$RAIZ"
chmod 755 "$RAIZ/versiones" "$RAIZ/registros"
chmod 750 "$RAIZ/compartido" "$RAIZ/copias"

install -o "$USUARIO" -g "$USUARIO" -m 644 "$AQUI/ecosystem.config.js" "$RAIZ/ecosystem.config.js"
install -o root -g root -m 755 "$AQUI/desplegar.sh" "$RAIZ/desplegar.sh"
install -o root -g root -m 755 "$AQUI/copiar-base.sh" "$RAIZ/copiar-base.sh"

# --- Postgres local: solo escucha en localhost (lo que trae Ubuntu por defecto). ---
if ! command -v psql >/dev/null; then
  apt-get update -qq && apt-get install -y -qq postgresql >/dev/null
fi
systemctl enable --now postgresql >/dev/null
ENV="$RAIZ/compartido/.env"
if [ ! -f "$ENV" ]; then
  CLAVE=$(openssl rand -hex 24)
  if sudo -u postgres psql -tAc "select 1 from pg_roles where rolname = '$USUARIO'" | grep -q 1; then
    sudo -u postgres psql -q -c "alter role $USUARIO with login password '$CLAVE'"
  else
    sudo -u postgres psql -q -c "create role $USUARIO with login password '$CLAVE'"
  fi
  sudo -u postgres psql -tAc "select 1 from pg_database where datname = '$BASE'" | grep -q 1 \
    || sudo -u postgres createdb -O "$USUARIO" "$BASE"
  umask 077
  cat > "$ENV" <<FIN
# Tablero de Capital Humano en la VPS (docs/DESPLIEGUE-VPS.md). Modo 600, dueño $USUARIO.
DATABASE_URL=postgres://$USUARIO:$CLAVE@127.0.0.1:5432/$BASE
DATABASE_SSL=desactivado
# Sin login propio todavía (D-003): el acceso lo cuida nginx con usuario y contraseña (D-011).
ACCESO_SIN_LOGIN=si
ENCABEZADOS_SEGURIDAD=nginx

# Civitas (D-010): completar con los datos de .env.local. El certificado va en compartido/.
CIVITAS_SERVIDOR=
CIVITAS_PUERTO=
CIVITAS_USUARIO=
CIVITAS_CONTRASENA=
CIVITAS_CERTIFICADO=$RAIZ/compartido/civitas.pem
CIVITAS_NOMBRE_CERTIFICADO=
FIN
  chown "$USUARIO:$USUARIO" "$ENV"
  chmod 600 "$ENV"
  unset CLAVE
  echo "Se creó la base $BASE y $ENV. Falta completar las variables de Civitas."
fi

# --- pm2 bajo systemd, para que vuelva después de un reinicio (pm2-$USUARIO.service). ---
if ! systemctl list-unit-files | grep -q "^pm2-$USUARIO.service"; then
  env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$USUARIO" --hp "$RAIZ" >/dev/null
fi

# --- Timers: sincronización cada hora de 7 a 20, y copia diaria de la base. ---
for unidad in tablero-capital-sincronizar.service tablero-capital-sincronizar.timer tablero-capital-copia.service tablero-capital-copia.timer; do
  install -o root -g root -m 644 "$AQUI/systemd/$unidad" "/etc/systemd/system/$unidad"
done
systemctl daemon-reload
systemctl enable --now tablero-capital-copia.timer >/dev/null
# La sincronización se prende recién después del primer deploy (desplegar.sh la necesita en actual/).
echo "Listo: $RAIZ, Postgres ($BASE), pm2-$USUARIO.service y los timers."
