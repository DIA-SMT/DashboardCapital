#!/usr/bin/env bash
# Tablero de Capital Humano en la VPS de la Dirección (D-011). Una sola vez, como root.
# Idempotente: se puede volver a correr. No toca nginx (docs/DESPLIEGUE-VPS.md).
#   bash preparar-servidor.sh
#
# Hace: usuario del sistema, carpetas, la base y su usuario en el Postgres que ya hay, el .env con
# la conexión (contraseña generada acá, nunca sale de la VPS), pm2 con su servicio, el respaldo
# diario y la sincronización cada hora (cron, como los demás proyectos de la VPS).
#
# La VPS es compartida: si algo de lo que crea ya existe y no es del tablero (puerto, usuario de
# Postgres, base), se detiene sin tocarlo.
set -euo pipefail

PROYECTO=tablero-capital
USUARIO=tablerocapital
BASE=tablero_capital
PUERTO=3028
RAIZ=/srv/$PROYECTO
AQUI=$(cd "$(dirname "$0")" && pwd)
ENV="$RAIZ/compartido/.env"

parar() { echo "$1"; exit 1; }

# --- Controles antes de tocar nada. ---
# Node 22.18 o más nuevo: los scripts importan .ts directo (type stripping).
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=18)?0:1)' \
  || parar "Hace falta Node 22.18 o más nuevo (hay $(node -v))."
command -v pm2 >/dev/null || parar "Falta pm2."
command -v psql >/dev/null || parar "Falta Postgres: este script usa el que ya tiene la VPS."
if ss -ltnH "sport = :$PUERTO" | grep -q . && ! pgrep -u "$USUARIO" -f "next" >/dev/null 2>&1; then
  parar "El puerto $PUERTO ya lo usa otra app. Cambialo en preparar-servidor.sh, desplegar.sh, ecosystem.config.js y nginx-tablero-capital-proxy.conf."
fi
if grep -rqE "127\.0\.0\.1:$PUERTO([^0-9]|$)" /etc/nginx/ 2>/dev/null && [ ! -e /etc/nginx/sites-available/$PROYECTO ]; then
  parar "Hay un sitio de nginx que ya apunta al puerto $PUERTO."
fi
existe_rol=$(sudo -u postgres psql -XtAc "select 1 from pg_roles where rolname = '$USUARIO'")
existe_base=$(sudo -u postgres psql -XtAc "select 1 from pg_database where datname = '$BASE'")
if [ ! -f "$ENV" ] && { [ -n "$existe_rol" ] || [ -n "$existe_base" ]; }; then
  parar "Ya hay un usuario o una base \"$USUARIO\"/\"$BASE\" en Postgres y no hay $ENV: no se tocan."
fi

# --- Usuario del sistema y carpetas. ---
if ! id "$USUARIO" >/dev/null 2>&1; then
  useradd --system --home-dir "$RAIZ" --create-home --shell /bin/bash "$USUARIO"
fi
mkdir -p "$RAIZ"/{versiones,compartido,registros}
chown "$USUARIO:$USUARIO" "$RAIZ" "$RAIZ"/{versiones,compartido,registros}
# 751: nginx (www-data) tiene que poder atravesarla para servir .next/static. Con 750, los estáticos dan 403.
chmod 751 "$RAIZ"
chmod 755 "$RAIZ/versiones" "$RAIZ/registros"
chmod 750 "$RAIZ/compartido"

install -o "$USUARIO" -g "$USUARIO" -m 644 "$AQUI/ecosystem.config.js" "$RAIZ/ecosystem.config.js"
install -o root -g root -m 755 "$AQUI/desplegar.sh" "$RAIZ/desplegar.sh"

# --- Base y usuario en Postgres (solo escucha en 127.0.0.1). La contraseña no se muestra. ---
if [ ! -f "$ENV" ]; then
  CLAVE=$(openssl rand -hex 24)
  sudo -u postgres psql -Xq -v ON_ERROR_STOP=1 -v clave="$CLAVE" <<FIN
create role $USUARIO with login password :'clave';
create database $BASE owner $USUARIO;
revoke connect on database $BASE from public;
FIN
  umask 077
  cat > "$ENV" <<FIN
# Tablero de Capital Humano en la VPS (docs/DESPLIEGUE-VPS.md). Modo 600, dueño $USUARIO.
DATABASE_URL=postgres://$USUARIO:$CLAVE@127.0.0.1:5432/$BASE
DATABASE_SSL=desactivado
# Firma las sesiones del ingreso (D-012). Si cambia, todos vuelven a ingresar.
SESSION_SECRET=$(openssl rand -base64 48)
ENCABEZADOS_SEGURIDAD=nginx

# Civitas (D-010): completar con los datos de .env.local. El certificado va en compartido/.
CIVITAS_SERVIDOR=
CIVITAS_PUERTO=
CIVITAS_USUARIO=
CIVITAS_CONTRASENA=
CIVITAS_CERTIFICADO=$RAIZ/compartido/civitas.pem
CIVITAS_NOMBRE_CERTIFICADO=
FIN
  unset CLAVE
  chown "$USUARIO:$USUARIO" "$ENV"
  chmod 600 "$ENV"
  echo "Se creó la base $BASE y $ENV. Falta completar las variables de Civitas."
fi

# --- pm2 bajo systemd, para que vuelva después de un reinicio (pm2-$USUARIO.service). ---
if ! systemctl list-unit-files | grep -q "^pm2-$USUARIO.service"; then
  env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$USUARIO" --hp "$RAIZ" >/dev/null
fi

# --- Respaldo diario y sincronización cada hora (cron.d, como los demás proyectos). ---
install -o root -g root -m 755 "$AQUI/respaldo-tablero-capital.sh" /usr/local/bin/respaldo-tablero-capital.sh
install -o root -g root -m 644 "$AQUI/cron/respaldo-tablero-capital" /etc/cron.d/respaldo-tablero-capital
install -o root -g root -m 644 "$AQUI/cron/sincronizar-tablero-capital" /etc/cron.d/sincronizar-tablero-capital

echo "Listo: $RAIZ, base $BASE, pm2-$USUARIO.service, respaldo (8:30) y sincronización (cada hora de 7 a 20)."
