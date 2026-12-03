# Decisiones

Registro de por qué el sistema es como es. **Las más nuevas van arriba.** Nunca se borra una entrada: si cambia, se escribe otra que la reemplaza y se la cita.

---

## D-008 · De las fuentes nuevas se guarda lo mínimo; del censo y de la selección, solo conteos

**Fecha:** 2026-12-03 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** Las planillas de las fuentes nuevas traen muchos más datos personales que la nómina:
- Selección: nombre, DNI, correo, teléfonos y CV de postulantes, que no son empleados.
- Censo: domicilios y el tipo de discapacidad.
- Licencias: número de afiliado y descripciones que pueden tener diagnósticos.
- Controles: los nombres de quienes auditaron.

D-004 alcanza para la nómina, pero hay que decir qué pasa con estas.

**Decisión.**
- Nunca se leen nombre, DNI, CUIL, número de afiliado, correo, teléfono, domicilio, CV, descripciones ni observaciones libres. El número de afiliado se usa en memoria para no contar dos veces un parte repetido entre planillas, y se descarta.
- Altas, bajas, reubicaciones y evaluaciones guardan el legajo. Hace falta para no duplicar filas, y es el mismo identificador que ya está en `agentes_corte`.
- Del **censo** y de la **selección de personal** se guardan **solo conteos por categoría** (tabla `conteos`), sin filas por persona. Postulantes y censados no se pueden cruzar con nada.
- De la discapacidad se guarda solo si se declaró o no, nunca cuál. Lo mismo con el otro trabajo.
- Los tests (`src/domain/fuentes.test.ts`) comprueban con planillas de ejemplo que esos datos no llegan a lo que se guarda.

**Consecuencias.**
- No se puede cruzar el censo con la nómina, por ejemplo el nivel educativo por repartición del corte. Si hiciera falta, se agrega ese conteo en `resumirCenso`.
- Del censo no hay pirámide de edad por sexo: se guardan las dos distribuciones por separado.
- Una columna nueva que se quiera usar se agrega en `src/domain/fuentes.ts`, con una entrada acá si es un dato personal.

---

## D-007 · Las otras planillas se leen solas desde Google Sheets

**Fecha:** 2026-12-03 · **Pidió:** Dirección de Capital Humano («vamos haciendo la sincronización por Drive o Google Sheets»)

**Contexto.** Las fuentes del Data Studio que no son la nómina (altas, bajas, reubicaciones, controles, licencias, evaluaciones, selección, censo) son planillas de Google que distintas áreas mantienen a mano. El relevamiento está en `docs/fuentes.md`. Pedirles que exporten y suban archivos agrega trabajo y hace que el tablero se atrase. El acceso a Civitas está en trámite. Cuando llegue, altas y bajas podrían salir de ahí.

**Decisión.**
- El tablero lee las planillas con la **API de Google Sheets y una cuenta de servicio de solo lectura** (`spreadsheets.readonly`). El token JWT se firma con `node:crypto`, sin librerías, como en OrganizacionDia. Cada planilla se comparte con el correo de la cuenta como «Lector».
- Los links se configuran en **Datos → Fuentes automáticas**, sin tocar código ni variables. Una fuente puede tener varias planillas: licencias tiene una por período, y selección una por proceso.
- Cada sincronización **reemplaza** los datos de la fuente en una transacción. Las columnas se reconocen por encabezado. Si la planilla no cambió (huella sha256), no se escribe. Si falla, quedan los datos anteriores y el motivo se ve en Datos.
- Se dispara de tres formas:
  - la tarea programada `GET /api/cron/sincronizar`, con `CRON_SECRET` comparado en tiempo constante (estándar DIA 03 §129);
  - `npm run sincronizar`, para un timer de systemd;
  - el botón «Sincronizar ahora».
- La nómina sigue entrando por la carga de cortes, que es la única fuente con fotos por fecha.

**Alternativas descartadas.**
- Leer desde Drive con un export a .xlsx. Hay que pedir un scope de Drive más amplio y descargar el archivo entero. La Sheets API devuelve los valores sin formato con un permiso más chico.
- Una API key con planillas públicas. Expondría datos personales.
- Que cada área suba un Excel. Es lo que se quiere evitar.

**Consecuencias.**
- Hace falta que la DIA cree la cuenta de servicio y que Capital Humano comparta cada planilla (`docs/fuentes.md`).
- Si un área renombra una columna obligatoria, la fuente queda en error hasta que se agregue el alias. El resto del tablero sigue andando.
- Las altas y bajas de Movimientos (planillas de Civitas) no tienen por qué coincidir con las de Evolución (comparación de cortes). La diferencia se explica en `docs/fuentes.md`.

---

## D-006 · La planilla es la fuente; la antigüedad se cuenta desde el ingreso

**Fecha:** 2026-12-03 · **Pidió:** Dirección de Capital Humano («esa es toda la info real»)

**Contexto.** No hay otras fuentes además de la planilla de Google Sheets y del Data Studio. Al importar la planilla, los totales por convenio de los 18 cortes coincidieron exactamente con «CANTIDAD AGENTES», y el último corte con el total del Data Studio: 4.532. El detalle está en `docs/analisis-tablero-actual.md` §5. Con los datos reales aparecieron dos cosas:
- La columna «Antig_a» vale 0 en el 80 % de los agentes. Es la antigüedad reconocida por servicios anteriores, no los años en el municipio.
- Hay 70 categorías distintas.

**Decisión.**
- La carga inicial es la planilla completa (`npm run importar:planilla`). Los puntos viejos de dic-2022 y oct-2023 se muestran como están, aunque no se parezcan a los actuales.
- La antigüedad se calcula como los años entre `fecha_ingreso` y la fecha del corte (`SQL_RANGO_ANTIGUEDAD`). La columna `antiguedad_anios` se sigue guardando, pero no se usa.
- Las categorías se muestran en un ranking con las 12 principales; el resto queda plegado.

**Consecuencias.** Si Capital Humano quiere sumar la antigüedad reconocida, es una suma en `SQL_RANGO_ANTIGUEDAD`. Las reparticiones 1810 a 1814 aparecen sin secretaría en los cortes de nov-2025 a feb-2026, porque así vienen de Civitas.

---

## D-005 · Gráficos propios en SVG, sin librería

**Fecha:** 2026-12-03 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** El tablero necesita barras, donas, columnas, una pirámide y líneas. Una librería de gráficos suma peso al cliente y trae su propio estilo, que después hay que pelear para que se parezca a DimTest.

**Decisión.** Los gráficos están en `src/components/graficos.tsx`. Se dibujan en el servidor como SVG y HTML, sin JavaScript en el navegador. La paleta categórica tiene un orden fijo: `#0166ff`, `#f47230`, `#00b894`, `#f2a600`, `#ee7fac`, `#008a17`, `#6a4ce2`, `#ec4647`, y un gris `#a9b6c8` para «el resto». Se validó para daltonismo con el validador de paletas: pasa todos los chequeos y solo da aviso de contraste. El color sigue a la categoría: cada grupo de convenio usa su posición en `GRUPOS`.

**Consecuencias.**
- Por ese aviso de contraste, los valores van escritos junto a las marcas, y cada gráfico de líneas tiene su tabla plegada.
- Los textos nunca van en el color de la serie.
- El hover de los puntos es un `<title>` nativo. Si hiciera falta zoom o selección de rangos, habría que revisar esta decisión.
- Los tokens de color se leen con `var()` desde el SVG. Por eso el `@theme` de `globals.css` es `static`: sin eso, Tailwind los descarta.

---

## D-004 · Solo se guardan los datos que usan los indicadores

**Fecha:** 2026-12-03 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** El export de Civitas trae nombre y apellido, CUIL, domicilio y teléfono de cada agente. La planilla vieja los copiaba enteros en cada hoja con fecha, compartida en Google Drive.

**Decisión.** La importación (`src/domain/corte.ts`) lee solo las columnas de `COLUMNAS`: legajo, convenio, situación, repartición y secretaría (de dependencia y de trabajo), categoría, fecha de nacimiento, sexo, antigüedad, fechas de ingreso, fin de contrato y egreso, función, agrupamiento, localidad y título. El resto del archivo se descarta en memoria. El archivo no se guarda.

**Consecuencias.**
- El tablero no puede mostrar listados nominales. Si Capital Humano los pide, va a ser una decisión nueva, con control de acceso por rol.
- El legajo sí se guarda, porque hace falta para calcular altas y bajas.

---

## D-003 · Sin login todavía: la app no arranca en producción

**Fecha:** 2026-12-03 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** El estándar pide el ingreso de empleados con Ciudad Digital (Cidituc). Todavía no está pedido para este sistema, y el tablero muestra datos de la nómina.

**Decisión.** Hasta que esté el login, `src/lib/entorno.ts` corta el arranque en producción salvo que se defina `ACCESO_SIN_LOGIN=si`. Esa variable es solo para una demo en una red interna controlada. En desarrollo no hace falta.

**Consecuencias.** Antes de publicar hay que hacer tres cosas: pedir el alta en Cidituc, agregar `exigirUsuario()` en cada página y acción, y definir quién puede cargar cortes y editar convenios.

---

## D-002 · Estilo visual de DimTest y Applaza

**Fecha:** 2026-12-03 · **Pidió:** Dirección de Capital Humano

**Contexto.** Capital Humano pidió reorganizar el tablero tomando como referencia el estilo de DimTest y Applaza. El tablero viejo tenía 19 páginas de Data Studio sin navegación clara y con filtros distintos en cada una.

**Decisión.**
- Se copian el stack, los tokens (`globals.css`), las fuentes Outfit y DM Sans y las piezas de interfaz de `C:\Repos\DimTest`.
- Las 19 páginas se agrupan en 5 secciones: Resumen, Dotación, Estructura, Perfil y Evolución. La carga va en Datos.
- Los filtros van en una sola barra, igual en todas las secciones, y se guardan en la URL.

**Consecuencias.** Un link con filtros se puede compartir. Las secciones de otras fuentes (controles, censo, evaluaciones) se van a sumar a la misma barra de navegación.

---

## D-001 · Seguimos los estándares DIA

**Fecha:** 2026-12-03 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** Para que los proyectos no sean cada uno un mundo distinto.

**Decisión.** El proyecto sigue `estandares-dia`. Las excepciones se registran acá.

**Consecuencias.** Excepciones a la fecha:
- Todavía no hay login (D-003).
- No hay Playwright: los circuitos se prueban con Vitest sobre PGlite en memoria y a mano en el navegador.
