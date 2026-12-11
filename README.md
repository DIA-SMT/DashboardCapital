# Tablero de Capital Humano

Tablero de indicadores de la Dirección de Capital Humano de la Municipalidad de San Miguel de Tucumán. Reemplaza al tablero de Data Studio y a la planilla de Google Sheets que lo alimentaba. La nómina, las altas y las bajas se leen directo de la base de Civitas, o se carga el export a mano: no hay que copiar hojas ni arrastrar fórmulas. Las auditorías laborales se leen solas desde Google Sheets (D-015, D-016).
Desarrollado por la Dirección de Inteligencia Artificial.

- Análisis del tablero anterior: [docs/analisis-tablero-actual.md](docs/analisis-tablero-actual.md) · Decisiones: [docs/DECISIONES.md](docs/DECISIONES.md) · Fuentes automáticas: [docs/fuentes.md](docs/fuentes.md) · Pedidos: [docs/PEDIDOS.md](docs/PEDIDOS.md)

## Estado

| Etapa | Contenido | Estado |
|---|---|---|
| 1 · Nómina | Resumen, Dotación, Estructura, Perfil, Evolución, carga de cortes y migración de la planilla vieja | 🟡 Funcionando en local con los datos reales: 18 cortes, totales validados contra la planilla y el Data Studio |
| 3 · Migue | Asistente con IA en todas las páginas e informes en PDF (D-017) | 🟢 En producción |
| 2 · Otras fuentes | Movimientos (altas y bajas de Civitas) y Auditorías (controles, de Google Sheets). Reubicaciones, Evaluaciones, Selección, Censo y licencias se sacaron (D-015, D-016) | 🟡 Funcionando en local con planillas de ejemplo. Falta conectar la cuenta de Google de la DIA y que se compartan las planillas reales (docs/PEDIDOS.md) |

### Integraciones

| Pieza | Estado | Qué falta |
|---|---|---|
| Civitas (nómina, altas y bajas) | Automática, de la base `GRH_TUCUMAN` con un usuario de solo lectura (D-010). La carga manual del .xlsx sigue andando | Usuario propio y vista con sexo, edad, localidad y título (docs/PEDIDOS.md #4) |
| Planilla vieja (Google Sheets) | Real: `npm run importar:planilla` | Importada en local el 03/12/2026. Falta repetirlo en la base de producción |
| Otras planillas (Google Sheets) | Automática, con la cuenta de Google de la DIA y permiso de solo lectura (D-007, D-009) | Conectar la cuenta y compartir las 8 planillas (docs/PEDIDOS.md #1 y #2) |
| Ingreso con Ciudad Digital (Cidituc) | Falta | Sin login la app no arranca en producción (D-003) |

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind 4 · Postgres (PGlite en local) · zod · exceljs · Vitest. Gráficos propios en SVG, sin librería (D-005). Sigue los estándares DIA (`estandares-dia`).

## 1. Correr en la computadora

Requisitos: Node 24.

```bash
npm install
npm run dev
```

Sin `.env.local`, la app arranca en **modo local** con una base PGlite en `.local/pgdata`. La primera vez está vacía. Entrá a **Datos** y tocá **Cargar datos de ejemplo** para ver el tablero con nueve cortes inventados y su historia.

Para usar un Postgres real, copiá `.env.example` a `.env.local` y completá `DATABASE_URL`.

## 2. Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta el tablero en http://localhost:3000 |
| `npm run verificar` | typecheck + lint + tests unitarios + tests de base + build |
| `npm test` | Tests unitarios (`src/**/*.test.ts`) |
| `npm run test:integracion` | Importación y consultas sobre PGlite en memoria (`tests/integracion/`) |
| `npm run db:migrar` | Aplica las migraciones pendientes a `DATABASE_URL` |
| `npm run db:local:reiniciar` | Borra la base local; se vuelve a crear vacía con `npm run dev` |
| `npm run datos:ejemplo` | Escribe una planilla y un corte inventados en `datos-ejemplo/` para probar la carga |
| `npm run importar:planilla -- archivo.xlsx [--reemplazar]` | Importa la planilla vieja completa (todas las hojas con fecha y los históricos) |
| `npm run sincronizar [-- --forzar]` | Lee las fuentes automáticas configuradas (Civitas y planillas), igual que la tarea programada |
| `npm run civitas:certificado` | Lee y fija el certificado del SQL Server de Civitas en `.local/civitas.pem` y `.env.local`. Se vuelve a correr si se reinicia SQL Server (D-010) |
| `npm run google:autorizar -- --cuenta <correo> [--probar <link>]` | Conecta una vez la cuenta de Google de la DIA y guarda el permiso en `.env.local` (D-009) |

Los scripts que tocan la base local necesitan `npm run dev` apagado: PGlite no admite dos procesos a la vez.

## 3. Cómo se cargan los datos

**Todas las semanas (o cuando se exporte la nómina):**
1. En Civitas, exportá la nómina a Excel (.xlsx), con las mismas columnas que se pegaban en la planilla.
2. En el tablero, entrá a **Datos → Subir un corte**, elegí el archivo y la fecha del corte, y tocá **Cargar**.
3. El tablero se actualiza solo. Si faltan columnas, hay filas sin legajo o aparecen convenios desconocidos, se avisa en la tabla de cortes.

**Una sola vez, para traer la historia:**
1. En Google Sheets, abrí la planilla vieja y elegí **Archivo → Descargar → Microsoft Excel (.xlsx)**.
2. Con el servidor apagado, corré `npm run importar:planilla -- ruta/a/la/planilla.xlsx`.
3. Se importan como cortes todas las hojas con fecha en el nombre, por ejemplo `02-12-2026`. Las hojas «CANTIDAD AGENTES» y «POR SECRETARIA» se cargan como series históricas para el gráfico de evolución.

La planilla completa también se puede subir desde **Datos**, pero puede pasar el límite de 15 MB.

**Con Civitas en uso** (D-010), la nómina, las altas y las bajas se leen solas: queda un corte por mes, y el del mes en curso se actualiza en cada lectura. Se activa en **Datos → Fuentes automáticas → Civitas**.

**Las otras planillas** se leen solas. Se configuran una vez en **Datos → Fuentes automáticas**: se pega el link de cada una y se comparte con la cuenta de Google de la DIA. Ver [docs/fuentes.md](docs/fuentes.md).

### Qué se cuenta

- Un **corte** es la foto de la nómina en una fecha.
- La **dotación** son los agentes cuyo convenio tiene grupo en el catálogo: planta permanente, contratados, docentes, funcionarios, gabinete y temporarios. Proceso de baja y adscriptos quedan afuera. El catálogo se edita en **Datos → Convenios**.
- Las **altas y bajas** salen de comparar los legajos de un corte con los del anterior. Un pase entre reparticiones no cuenta.

## 4. Puesta en producción

Corre en la VPS de la Dirección, con Postgres local (D-011). Se ingresa con usuario y contraseña propios del tablero (D-012). Cómo se instala, se despliega y se vuelve atrás: [docs/DESPLIEGUE-VPS.md](docs/DESPLIEGUE-VPS.md).

### Variables

| Variable | Obligatoria | Para qué | Secreta |
|---|---|---|---|
| `DATABASE_URL` | Sí, en producción | Postgres de la app. Sin ella: modo local | Sí |
| `DIRECT_URL` | No | Conexión directa para `db:migrar` si `DATABASE_URL` pasa por un pooler | Sí |
| `DATABASE_SSL` | No | `requerido` (por defecto, salvo localhost) o `desactivado` | No |
| `SESSION_SECRET` | Sí, en producción | Firma la cookie de sesión del ingreso, 32 caracteres o más (`openssl rand -base64 48`). Si cambia, todos vuelven a ingresar | Sí |
| `ENCABEZADOS_SEGURIDAD` | No | `nginx` si el proxy ya pone los encabezados de seguridad | No |
| `GOOGLE_OAUTH_CLIENTE_ID` | Para las fuentes automáticas | ID del cliente OAuth «App de escritorio» de la DIA | No |
| `GOOGLE_OAUTH_CLIENTE_SECRETO` | Junto con la anterior | Secreto de ese cliente | Sí |
| `GOOGLE_OAUTH_TOKEN` | Junto con la anterior | Permiso de lectura que guarda `npm run google:autorizar` (refresh token) | Sí |
| `GOOGLE_OAUTH_CUENTA` | Junto con la anterior | Correo de la cuenta autorizada; lo guarda el mismo script | No |
| `GOOGLE_CUENTA_SERVICIO_EMAIL` | Alternativa a las cuatro anteriores | Correo de una cuenta de servicio de solo lectura (`client_email`) | No |
| `GOOGLE_CUENTA_SERVICIO_CLAVE` | Junto con la anterior | Clave privada de la cuenta (`private_key`, con los saltos de línea escritos como `\n`) | Sí |
| `CIVITAS_SERVIDOR` | Para leer Civitas | Servidor SQL de Civitas | No |
| `CIVITAS_PUERTO` | No | Puerto (por defecto 1433) | No |
| `CIVITAS_BASE` | No | Base (por defecto `GRH_TUCUMAN`) | No |
| `CIVITAS_USUARIO` | Junto con el servidor | Usuario de solo lectura | No |
| `CIVITAS_CONTRASENA` | Junto con el servidor | Su contraseña | Sí |
| `CIVITAS_CERTIFICADO` | Si el certificado no es de una CA pública | Archivo .pem con el certificado del servidor; lo escribe `npm run civitas:certificado` | No |
| `CIVITAS_NOMBRE_CERTIFICADO` | Junto con el certificado | Nombre que figura en el certificado; lo escribe el mismo script | No |
| `CRON_SECRET` | Para la tarea programada | Secreto de `/api/cron/sincronizar`, de 32 caracteres o más. Sin él, la ruta responde 401 | Sí |
| `OPENROUTER_API_KEY` | Para Migue con modelo | Clave de OpenRouter. Sin ella, Migue contesta con la guía y las cifras, y los informes salen sin redactar (D-017) | Sí |
| `OPENROUTER_MODEL` | No | Modelo, `<proveedor>/<modelo>` (por defecto `openai/gpt-4o-mini`) | No |
| `APP_URL` | No | URL del tablero, para el encabezado `HTTP-Referer` de OpenRouter | No |
| `MIGUE_TOPE_PERSONA`, `MIGUE_TOPE_GLOBAL` | No | Consultas al modelo por hora, por persona (20) y en total (300) | No |
| `MIGUE_API_KEY`, `MIGUE_DASHBOARD_URL` | No, van juntas | Reporte al tablero de Migues de organizacionDIA | La clave, sí |

### Tarea programada

`GET /api/cron/sincronizar` con `Authorization: Bearer <CRON_SECRET>` sincroniza todas las fuentes. Es idempotente. En Vercel: `"schedule": "0 10 * * *"` (07:00 en Tucumán). En la VPS: cron con `npm run sincronizar`, cada hora de 7 a 20 (D-011). Detalle en [docs/fuentes.md](docs/fuentes.md).

### Base y migraciones

**Primero migrar, después desplegar.** Corré `npm run db:migrar` contra la base de producción. Las migraciones están en `supabase/migrations/`.

## 5. Estructura

```
src/
├─ app/(tablero)/        páginas: nómina (Resumen, Dotación, Estructura, Perfil, Evolución), Movimientos,
│                        Auditorías, Informes, Datos y Usuarios
├─ app/api/cron/         tarea programada de sincronización
├─ app/api/migue/        el chat de Migue
├─ features/migue/       Migue: guía, herramientas, modelo, tope, registro y el chat (D-017)
├─ features/informes/    informes de Migue y su PDF
├─ features/tablero/     filtros por URL y consultas de los indicadores
├─ features/carga/       subida del Excel, importación, catálogo de convenios
├─ features/sincronizacion/  lectura de Google Sheets, motor, acciones y sección de Datos
├─ features/indicadores/ consultas de las páginas que salen de las fuentes automáticas
├─ domain/               lógica pura: lectura de celdas, cortes, tablas y fuentes, históricos, rangos, nombres
├─ components/           ui.tsx (tarjetas, paneles) y graficos.tsx (SVG)
└─ lib/                  base (PGlite / Postgres), entorno, formato de fechas y números
scripts/                 migrar, importar la planilla, sincronizar, generar datos de ejemplo
supabase/migrations/     esquema
tests/integracion/       circuito completo sobre PGlite en memoria
```

## 6. Seguridad y datos personales

- **No se guardan** nombre y apellido, CUIL, domicilio ni teléfono, aunque vengan en el Excel. Solo se guarda lo que usan los indicadores: legajo, convenio, repartición, categoría, fecha de nacimiento, sexo, fechas de ingreso y egreso, función, localidad, título (D-004).
- Igual son datos personales de empleados municipales (Ley 25.326): el tablero es solo para personal de Capital Humano y necesita login antes de salir de la red local (D-003).
- RLS activado en todas las tablas. Los logs no llevan datos de agentes.
- De Civitas se leen solo códigos y fechas laborales del legajo y los nombres de los catálogos, con un usuario de solo lectura (D-010).
- De las planillas sincronizadas tampoco se guardan nombres, DNI, afiliados, contactos, domicilios, CV ni diagnósticos. Del censo y de la selección, solo conteos (D-008).
- El permiso de Google es solo de lectura de planillas, y las planillas no se hacen públicas (D-007, D-009). El token y el secreto del cliente viven en el entorno, nunca en el repositorio.
- Los archivos `.xlsx` y `.csv` están en `.gitignore`: nunca se suben al repositorio.
- Migue (D-017) solo lee cifras agregadas: al proveedor del modelo no viaja ningún legajo ni dato de un agente, con `data_collection: deny`. Rechaza las preguntas con DNI, CUIL, teléfonos o correos, y guarda las consultas 90 días.

## 7. Documentos

| Documento | Qué tiene |
|---|---|
| [docs/analisis-tablero-actual.md](docs/analisis-tablero-actual.md) | Cómo funcionaban el tablero de Data Studio y la planilla, qué problemas tenían y qué preguntas quedan abiertas |
| [docs/DECISIONES.md](docs/DECISIONES.md) | Registro de decisiones |
| [docs/fuentes.md](docs/fuentes.md) | Fuentes automáticas: puesta en marcha, qué se lee de cada planilla, errores |
| [docs/PEDIDOS.md](docs/PEDIDOS.md) | Lo que hace falta de otras áreas |
| [docs/DESPLIEGUE-VPS.md](docs/DESPLIEGUE-VPS.md) | El tablero en la VPS: instalación, despliegue, respaldos |

## 8. Pendientes

- [ ] Ingreso con Ciudad Digital y roles (D-003).
- [x] Importar la planilla real y validar los totales contra la planilla y el Data Studio (D-006).
- [x] Etapa 2: sincronización de las otras planillas y sus páginas (D-007, D-008).
- [ ] Conectar la cuenta de Google de la DIA y compartir las planillas (docs/PEDIDOS.md #1 y #2). Después, revisar con las planillas reales los encabezados y los avisos de columnas faltantes.
- [x] Tarea programada: cron en la VPS (D-011).
- [x] Leer la nómina, las altas y las bajas de Civitas (D-010).
- [ ] Civitas: usuario propio y vista con datos personales mínimos (docs/PEDIDOS.md #4).
- [x] Despliegue: VPS de la Dirección, Postgres local y runbook (D-011, docs/DESPLIEGUE-VPS.md).
