<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Tablero de Capital Humano: notas para agentes

Sigue los estándares de la DIA (`estandares-dia`). Ante la duda, mandan ellos. Las excepciones están registradas en `docs/DECISIONES.md`.

## Contexto
- Qué es: el tablero de indicadores de la nómina municipal, que reemplaza a un Data Studio alimentado por una planilla manual. Área: Dirección de Capital Humano. Público: empleados de Capital Humano.
- El sistema anterior y sus problemas están en `docs/analisis-tablero-actual.md`. Las decisiones se registran en `docs/DECISIONES.md`, arriba.

## Idioma
- UI y textos en español rioplatense con voseo («Subí», «Elegí»). Nunca «Ingrese».
- Dominio en español: tablas, funciones, archivos. Inglés solo donde lo impone Next.

## Capas
- `app` (rutas, sin lógica) → `features/*` (`consultas.ts` server-only, `actions.ts`, `components/`) → `domain` (puro, sin IO) y `lib`.
- `src/domain/*`, `src/features/carga/importar.ts` y `src/features/sincronizacion/{motor,google,lectores}.ts` usan imports relativos con extensión `.ts` y nada de `@/`. Así los scripts de `scripts/` los importan con Node directo. Tampoco se usan parameter properties ni enums, porque Node solo quita los tipos.
- Los filtros viajan en la URL (`?corte=&secretaria=&reparticion=&convenio=`) y se validan en `features/tablero/filtros.ts`. Un valor inválido se ignora; no rompe la página.

## Datos
- Un corte es la foto de la nómina en una fecha: `cortes` + `agentes_corte`. La vista `dotacion` deja solo los convenios con grupo.
- **No guardar nunca** nombre, CUIL, domicilio ni teléfono (D-004). Si hace falta una columna nueva del Excel, se agrega a `COLUMNAS` en `src/domain/corte.ts` y se justifica en `DECISIONES.md`.
- La nómina, las altas y las bajas también se leen de la base de Civitas (D-010, `src/domain/civitas.ts`). De ahí se leen solo códigos y fechas laborales y los nombres de los catálogos: nunca nombre, documento, CUIL, domicilio, CBU, sueldos ni embargos.
- Las otras planillas se sincronizan desde Google Sheets con la cuenta de la DIA (D-007, D-009, `docs/fuentes.md`). Qué columnas se leen está en `src/domain/fuentes.ts`. Nunca nombres, DNI, afiliados, contactos, domicilios, CV ni textos libres; del censo y de la selección, solo conteos (D-008). Si cambia la interpretación, subir `VERSION_INTERPRETACION` en `src/features/sincronizacion/motor.ts`.
- Nunca loguear datos de agentes.

## Migue (D-017, estándar DIA 05)
- Chat en `src/features/migue/` (copia de CementerIA) e informes en `src/features/informes/`. Las preguntas de cada pantalla están escritas en `ayuda.ts`: si cambia una pantalla, se cambia ahí.
- Las herramientas solo devuelven cifras agregadas y pasan por `CAMPOS_PERMITIDOS`. Nunca un legajo ni un dato de un agente. Una herramienta nueva va también en el `CHECK` de `consultas_migue`.
- Los prompts tienen el hash fijado en `chat.test.ts`: si se cambian a propósito, se actualiza el hash.
- Nunca loguear la pregunta ni la respuesta: solo el resultado.

## Seguridad
- RLS en todas las tablas. `import "server-only"` en todo lo que toque la base.
- Ingreso con usuario y contraseña propios (D-012, `src/lib/auth/`, `src/features/acceso/`). Cada página y cada acción llaman a `exigirUsuario()`: el `proxy.ts` y el layout no son la barrera. Las cuentas se manejan en la sección Usuarios, solo para cuentas que administran (`exigirAdministrador()`, D-014), o con `npm run usuarios`. Sin `SESSION_SECRET` la app no arranca en producción.
- Nunca loguear correos, contraseñas ni IP de los intentos de ingreso: solo el motivo.

## Visual
- Estilo DimTest / Applaza (D-002). Tokens en `src/app/globals.css`, nada de colores sueltos. Piezas en `src/components/ui.tsx`.
- Gráficos en `src/components/graficos.tsx`, SVG propio (D-005). Los colores de serie van en orden fijo y siguen a la categoría: el grupo de convenio usa su índice en `GRUPOS`. Cada gráfico muestra los valores escritos o tiene una tabla.
- Los tokens que se leen con `var()` desde atributos SVG existen porque el `@theme` es `static`. No sacarlo.
- Accesibilidad AA: foco visible, teclado, 375 px sin desborde.

## Cambios de esquema
1. Nueva migración en `supabase/migrations/<timestamp>_<descripcion>.sql`, con RLS en las tablas nuevas.
2. Test en `tests/integracion/`.
3. Que sea compatible con la versión anterior: primero agregar, después borrar.

## Antes de terminar
```
npm run verificar        # typecheck + lint + tests + tests de base + build
```
Si tocaste una página, mirala en el navegador con datos de ejemplo, también a 375 px.
