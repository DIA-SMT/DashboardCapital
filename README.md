# Tablero de Capital Humano

Tablero de indicadores de la Dirección de Capital Humano de la Municipalidad de San Miguel de Tucumán. Reemplaza al tablero de Data Studio y a la planilla de Google Sheets que lo alimentaba. Ahora alcanza con subir el export de la nómina de Civitas: no hay que copiar hojas ni arrastrar fórmulas.
Desarrollado por la Dirección de Inteligencia Artificial.

- Análisis del tablero anterior: [docs/analisis-tablero-actual.md](docs/analisis-tablero-actual.md) · Decisiones: [docs/DECISIONES.md](docs/DECISIONES.md)

## Estado

| Etapa | Contenido | Estado |
|---|---|---|
| 1 · Nómina | Resumen, Dotación, Estructura, Perfil, Evolución, carga de cortes y migración de la planilla vieja | 🟡 Funcionando en local con los datos reales: 18 cortes, totales validados contra la planilla y el Data Studio |
| 2 · Otras fuentes | Controles, censo, evaluaciones, entrevistas, egresos | ⬜ Sin empezar |

### Integraciones

| Pieza | Estado | Qué falta |
|---|---|---|
| Nómina de Civitas | Manual: se sube el .xlsx exportado | Ver si Sistemas puede dar un export programado o una vista |
| Planilla vieja (Google Sheets) | Real: `npm run importar:planilla` | Importada en local el 03/12/2026. Falta repetirlo en la base de producción |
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

### Qué se cuenta

- Un **corte** es la foto de la nómina en una fecha.
- La **dotación** son los agentes cuyo convenio tiene grupo en el catálogo: planta permanente, contratados, docentes, funcionarios, gabinete y temporarios. Proceso de baja y adscriptos quedan afuera. El catálogo se edita en **Datos → Convenios**.
- Las **altas y bajas** salen de comparar los legajos de un corte con los del anterior. Un pase entre reparticiones no cuenta.

## 4. Puesta en producción

Todavía no está en producción: falta el ingreso con Ciudad Digital (D-003).

### Variables

| Variable | Obligatoria | Para qué | Secreta |
|---|---|---|---|
| `DATABASE_URL` | Sí, en producción | Postgres de la app. Sin ella: modo local | Sí |
| `DIRECT_URL` | No | Conexión directa para `db:migrar` si `DATABASE_URL` pasa por un pooler | Sí |
| `DATABASE_SSL` | No | `requerido` (por defecto, salvo localhost) o `desactivado` | No |
| `ACCESO_SIN_LOGIN` | Solo para una demo | `si` deja arrancar la app en producción sin login, en una red interna controlada | No |
| `ENCABEZADOS_SEGURIDAD` | No | `nginx` si el proxy ya pone los encabezados de seguridad | No |

### Base y migraciones

**Primero migrar, después desplegar.** Corré `npm run db:migrar` contra la base de producción. Las migraciones están en `supabase/migrations/`.

## 5. Estructura

```
src/
├─ app/(tablero)/        páginas: Resumen, Dotación, Estructura, Perfil, Evolución, Datos
├─ features/tablero/     filtros por URL y consultas de los indicadores
├─ features/carga/       subida del Excel, importación, catálogo de convenios
├─ domain/               lógica pura: lectura de celdas y cortes, históricos, rangos, nombres
├─ components/           ui.tsx (tarjetas, paneles) y graficos.tsx (SVG)
└─ lib/                  base (PGlite / Postgres), entorno, formato de fechas y números
scripts/                 migrar, importar la planilla, generar datos de ejemplo
supabase/migrations/     esquema
tests/integracion/       circuito completo sobre PGlite en memoria
```

## 6. Seguridad y datos personales

- **No se guardan** nombre y apellido, CUIL, domicilio ni teléfono, aunque vengan en el Excel. Solo se guarda lo que usan los indicadores: legajo, convenio, repartición, categoría, fecha de nacimiento, sexo, fechas de ingreso y egreso, función, localidad, título (D-004).
- Igual son datos personales de empleados municipales (Ley 25.326): el tablero es solo para personal de Capital Humano y necesita login antes de salir de la red local (D-003).
- RLS activado en todas las tablas. Los logs no llevan datos de agentes.
- Los archivos `.xlsx` y `.csv` están en `.gitignore`: nunca se suben al repositorio.

## 7. Documentos

| Documento | Qué tiene |
|---|---|
| [docs/analisis-tablero-actual.md](docs/analisis-tablero-actual.md) | Cómo funcionaban el tablero de Data Studio y la planilla, qué problemas tenían y qué preguntas quedan abiertas |
| [docs/DECISIONES.md](docs/DECISIONES.md) | Registro de decisiones |

## 8. Pendientes

- [ ] Ingreso con Ciudad Digital y roles (D-003).
- [x] Importar la planilla real y validar los totales contra la planilla y el Data Studio (D-006).
- [ ] Etapa 2: controles, censo, evaluaciones, entrevistas y egresos. Hoy esas fuentes solo existen dentro del Data Studio.
- [ ] Despliegue: servidor, base y runbook (`docs/despliegue.md`).
