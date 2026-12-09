# El tablero en la VPS de la Dirección

Desde D-011, el tablero corre en la VPS de la Dirección, con la misma forma que DimTest. La base es un Postgres en la misma VPS, y el acceso lo cuida nginx con usuario y contraseña hasta que llegue el ingreso con Ciudad Digital.

| | |
|---|---|
| Dirección | https://capital.195-35-42-168.sslip.io (provisoria, hasta tener el dominio oficial) |
| Usuario del sistema | `tablerocapital` |
| Carpeta | `/srv/tablero-capital` (751): `versiones/`, `actual` → la versión en uso, `compartido/.env` (600), `compartido/civitas.pem`, `registros/`, `copias/` |
| Proceso | pm2 `tablero-capital` en `127.0.0.1:3024`, servicio `pm2-tablerocapital` (vuelve solo después de un reinicio) |
| Base | Postgres local, base `tablero_capital`, usuario `tablerocapital`, solo en `127.0.0.1` |
| nginx | `/etc/nginx/sites-available/tablero-capital`, `snippets/tablero-capital-*.conf`, usuarios en `/etc/nginx/tablero-capital.htpasswd`, certificado de Let's Encrypt |
| Sincronización | `tablero-capital-sincronizar.timer`: cada hora de 7 a 20 (hora de Tucumán) corre `npm run sincronizar` |
| Copias | `tablero-capital-copia.timer`: todos los días a las 3:30, `pg_dump` en `copias/`, quedan 14 días |

Los archivos están en [`despliegue/`](../despliegue/). Todo se corre **como root** por SSH. Desde PowerShell, mejor subir los scripts con `scp` y correrlos allá: las comillas se rompen al pasar por SSH.

## Desplegar una versión nueva

```bash
bash /srv/tablero-capital/desplegar.sh          # el último commit de main
bash /srv/tablero-capital/desplegar.sh 1a2b3c4  # un commit puntual
```

El script:
1. Clona el commit en `versiones/<fecha>-<sha>` y enlaza `compartido/.env` como `.env.local`.
2. Corre `npm ci`, `npm run build` y `npm run db:migrar` como `tablerocapital`. Las migraciones son compatibles con la versión anterior, así que se aplican antes de cambiar.
3. Apunta `actual` a la versión nueva y hace `pm2 reload`. Si no responde en 60 segundos, vuelve sola a la anterior.

Quedan las 3 versiones más nuevas.

### Volver a la versión anterior a mano

```bash
ls -1dt /srv/tablero-capital/versiones/2*                    # la primera es la actual
ln -sfn /srv/tablero-capital/versiones/<anterior> /srv/tablero-capital/actual
sudo -u tablerocapital -H bash -c 'cd /srv/tablero-capital && PM2_HOME=/srv/tablero-capital/.pm2 pm2 reload tablero-capital --update-env'
```

## Instalación desde cero

Requisitos de la VPS: Node 22.18 o más nuevo, pm2, nginx y certbot (los mismos que DimTest).

1. Subir los scripts y preparar el servidor. Instala Postgres si falta, crea la base y escribe `compartido/.env` con una contraseña generada en la VPS:

   ```bash
   scp -r despliegue root@<vps>:/root/tablero-capital-despliegue
   ssh root@<vps> bash /root/tablero-capital-despliegue/preparar-servidor.sh
   ```

2. **Civitas.** En `/srv/tablero-capital/compartido/.env`, completar `CIVITAS_SERVIDOR`, `CIVITAS_PUERTO`, `CIVITAS_USUARIO`, `CIVITAS_CONTRASENA` y `CIVITAS_NOMBRE_CERTIFICADO` con los valores de `.env.local`. Copiar el certificado fijado:

   ```bash
   scp .local/civitas.pem root@<vps>:/srv/tablero-capital/compartido/civitas.pem
   ssh root@<vps> 'chown tablerocapital: /srv/tablero-capital/compartido/civitas.pem && chmod 600 /srv/tablero-capital/compartido/civitas.pem'
   ```

   La VPS tiene que llegar al puerto de Civitas: probarlo con `nc -zv <servidor> <puerto>`. Si no llega, Sistemas tiene que habilitar la IP de la VPS. Mientras tanto, la nómina se sube a mano en Datos.

3. Desplegar: `bash /srv/tablero-capital/desplegar.sh`. Al terminar prende el timer de sincronización.

4. **Usuario y contraseña.** Los crea quien administra el tablero, en la VPS. La contraseña se escribe ahí y no pasa por el chat:

   ```bash
   printf 'capitalhumano:%s\n' "$(openssl passwd -apr1)" > /etc/nginx/tablero-capital.htpasswd
   chown root:www-data /etc/nginx/tablero-capital.htpasswd && chmod 640 /etc/nginx/tablero-capital.htpasswd
   ```

   Para sumar otra persona, lo mismo con `>>` en vez de `>`.

5. nginx, primero solo HTTP para sacar el certificado:

   ```bash
   D=/root/tablero-capital-despliegue
   cp $D/nginx-tablero-capital-http.conf /etc/nginx/sites-available/tablero-capital
   ln -sfn /etc/nginx/sites-available/tablero-capital /etc/nginx/sites-enabled/tablero-capital
   nginx -t && systemctl reload nginx
   certbot certonly --nginx -d capital.195-35-42-168.sslip.io
   install -m 644 $D/nginx-tablero-capital-encabezados.conf /etc/nginx/snippets/tablero-capital-encabezados.conf
   install -m 644 $D/nginx-tablero-capital-proxy.conf /etc/nginx/snippets/tablero-capital-proxy.conf
   cp $D/nginx-tablero-capital.conf /etc/nginx/sites-available/tablero-capital
   nginx -t && systemctl reload nginx
   ```

6. Entrar al tablero, ir a **Datos → Fuentes automáticas → Civitas → Configurar** y tildar «Tomar la nómina, las altas y las bajas de Civitas». Las planillas de Google se configuran ahí mismo cuando Capital Humano las comparta (docs/PEDIDOS.md).

7. Verificar (abajo).

## Verificar

- `curl -sI https://capital.195-35-42-168.sslip.io/` da **401** sin usuario, y 200 con `-u capitalhumano`.
- Un CSS de `/_next/static/` da 200 con usuario. Cada encabezado de seguridad sale **una sola vez**. Un 403 es la carpeta en 750: tiene que ser 751.
- `/api/cron/sincronizar`, `/.env`, `/.git/config` y `/package.json` dan 404.
- `systemctl list-timers 'tablero-capital-*'` muestra los dos timers. `journalctl -u tablero-capital-sincronizar` muestra la última sincronización.
- `ss -ltn` muestra 3024 y 5432 solo en `127.0.0.1`.

## Copias de la base

Están en `/srv/tablero-capital/copias/`. Para restaurar una (pisa la base actual):

```bash
sudo -u tablerocapital -H bash -c 'cd /srv/tablero-capital && PM2_HOME=/srv/tablero-capital/.pm2 pm2 stop tablero-capital'
sudo -u postgres pg_restore --clean --if-exists --no-owner --role=tablerocapital -d tablero_capital /srv/tablero-capital/copias/tablero_capital-AAAAMMDD.dump
sudo -u tablerocapital -H bash -c 'cd /srv/tablero-capital && PM2_HOME=/srv/tablero-capital/.pm2 pm2 start tablero-capital'
```

Las copias quedan en la misma VPS: si se pierde la VPS, se pierden. Conviene bajar una de vez en cuando con `scp`.
