# Decisiones

Registro de por qué el sistema es como es. **Las más nuevas van arriba.** Nunca se borra una entrada: si cambia, se escribe otra que la reemplaza y se la cita.

---

## D-019 · Indicadores, tarjetas y gráficos con el estilo del tablero de Migues

**Fecha:** 2026-12-11 · **Pidió:** DIA

**Contexto.** Se pidió que el tablero se parezca al tablero de Migues de la DIA, más allá del color (D-018).

**Decisión.**
- Indicadores: ícono arriba, el número grande y la etiqueta abajo. El número lleva el color de su tono solo si significa algo (altas, bajas, ausentismo); si no, va en el color de los títulos. Dos por fila en el celular.
- Encabezados con título y bajada, sin el antetítulo visible (queda para lectores de pantalla) ni la hoja amarilla en los títulos de sección. La hoja sigue en el ingreso y en los PDF.
- Tarjetas menos redondeadas (14 px) y con más aire.
- Gráficos: líneas suavizadas sin pasarse de los valores (curva monótona), con área debajo cuando hay una sola serie y un punto por valor; columnas más anchas con grilla tenue; dona más gruesa con leyenda de rectángulos. Siguen las reglas de D-005: valores escritos o tabla, colores en orden fijo.
- Íconos del tablero (lucide), no emojis.

**Consecuencias.** Cambia en parte el lenguaje visual de D-002 (DimTest / Applaza) dentro del tablero; la marca de la ciudad, los colores y el ingreso no cambian.

---

## D-018 · Tema oscuro como opción

**Fecha:** 2026-12-11 · **Pidió:** DIA

**Contexto.** Se pidió un estilo oscuro como el del tablero de Migues de la DIA, sin dejar el claro.

**Decisión.**
- Un botón arriba a la derecha (sol / luna) cambia entre el tema claro y el oscuro. La elección queda en este navegador por un año, en la cookie `tema` (no es un dato personal), y el servidor la lee para que la página llegue con el tema puesto, sin parpadeo.
- Por defecto, el claro: es el de la identidad municipal (D-002), que no cambia.
- Al cambiar, la página pasa como una hoja, con el mismo paso de página curvado de El San Miguelino (`src/lib/papel/`): una foto de toda la pantalla, barra de arriba incluida (`html-to-image`, en el navegador, no sale de la computadora), se enrolla sobre un cilindro en WebGL y deja ver el otro tema. A oscuro la hoja avanza; a claro, vuelve. Migue queda encima. La foto se saca al acercarse al botón (o al tocarlo) y copia solo lo que está en pantalla; las fuentes, que van dentro de la foto, se preparan apenas la página queda quieta. Sin WebGL, si la foto no llega en 900 ms o con «reducir movimiento», el tema cambia directo.
- El oscuro son los mismos roles de color con otros valores (`:root[data-tema="oscuro"]` en `globals.css`); los componentes no cambian. Para lo poco que cambia además del color está la variante `oscuro:`. Se agregaron dos roles que el claro resolvía con colores fijos: `banda` (franja oscura con texto blanco) y `sobre-solido` (texto sobre un botón de color).
- La paleta de los gráficos en oscuro es la misma en el mismo orden, con la luminosidad ajustada y validada contra la superficie oscura (D-005). Los PDF siguen claros.

**Consecuencias.** Un color nuevo se agrega como rol en los dos temas. Los textos en el oscuro también cumplen AA.

---

## D-017 · Migue: el asistente con IA, con informes en PDF

**Fecha:** 2026-12-11 · **Pidió:** Dirección de Capital Humano (por la DIA)

**Contexto.** Se pidió sumar a Migue, el asistente de los sistemas de la DIA, para consultar el tablero y redactar informes generales o específicos que se puedan descargar en PDF. El estándar DIA 05 dice cómo es todo Migue y que se copia el de CementerIA.

**Decisión.**
- **El chat** es el de CementerIA (estándar DIA 05), con una sola piel: la burbuja abajo a la derecha en todas las páginas del tablero. Primero ofrece las preguntas de la pantalla a la vista, con la respuesta escrita en `src/features/migue/ayuda.ts` (no gastan modelo). Las preguntas libres van a `POST /api/migue/interno`, con sesión y del mismo sitio.
- **Herramientas de solo lectura y solo cifras agregadas**: catálogo, nómina, evolución, altas y bajas, auditorías y la guía. Llaman a las mismas consultas que las páginas, y lo que sale pasa por una lista cerrada de campos. Nunca sale un legajo ni un dato de un agente (D-004). Lo que viaja al proveedor son totales y conteos por convenio, secretaría, sexo, edad, antigüedad, motivo y mes.
- **Informes** en una sección nueva, `/informes`: tema (general, nómina, altas y bajas o auditorías), período, secretaría y qué destacar. Las cifras se reúnen con las mismas herramientas; Migue redacta el texto con ellas dentro de `<datos>`. Los gráficos y las tablas del informe salen de las cifras, no del texto del modelo, y se eligen según el tema (`src/features/informes/graficos.ts`). La página los dibuja con los gráficos del tablero y el PDF con SVG de react-pdf, con la misma paleta (D-005). Se guardan en la tabla `informes` y se descargan en PDF con `@react-pdf/renderer`, como los informes de DimTest.
- **Modelo**: OpenRouter con `openai/gpt-4o-mini` (`OPENROUTER_MODEL`), `data_collection: deny`, temperatura 0,2. Chat: 12 s y 700 tokens. Informe: 60 s y 1.800 tokens, porque redacta más y lo espera un formulario.
- **Sin modelo** (sin clave, falla o se pasó el tope), Migue contesta con las cifras armadas en palabras o con la guía, y el informe sale con un texto corto y las mismas tablas.
- **Tope** de 20 consultas por persona y 300 en total por hora (un informe cuenta como una). **Registro** en `consultas_migue`: solo inserción, 90 días, sin el texto de lo rechazado. Se purga con la sincronización de cada hora.
- El código va en `src/features/migue/` y `src/features/informes/` y no en `src/lib/migue/` como en CementerIA: en este proyecto `lib` no puede importar `features`, y las herramientas usan las consultas del tablero.
- El reporte al tablero de Migues de organizacionDIA queda escrito y apagado hasta que se dé de alta el slug y se cargue `MIGUE_API_KEY`.

**Consecuencias.**
- La clave de OpenRouter vive solo en el entorno de la VPS. Si se cambia, se cambia `OPENROUTER_API_KEY` y se recarga la app.
- Un texto de Migue puede equivocarse al redactar: la página y el PDF lo dicen, y las tablas tienen las cifras tal cual.
- Si se agrega una herramienta, se suma también al `CHECK` de `consultas_migue` (lo controla un test).

---

## D-016 · También se saca Reubicaciones

**Fecha:** 2026-12-11 · **Pidió:** Dirección de Capital Humano

**Contexto.** D-015 dejó Reubicaciones en Movimientos porque no estaba en la lista de lo que se sacaba. La planilla LISTADO REUBICACION nunca se compartió, así que la sección no mostraba nada.

**Decisión.** Reubicaciones se suma a `FUENTES_RETIRADAS`: sale de Movimientos y de Datos. Movimientos queda con altas y bajas, de Civitas. Reemplaza lo que D-015 decía de Reubicaciones.

**Consecuencias.** Si se vuelve a pedir, se puede leer la planilla (motivo, estado y quién lo pidió) o contar los pases con el historial de Civitas (`LEGAJO_JRN`, desde julio de 2025), sin motivo ni estado.

---

## D-015 · Un tablero más simple: nómina, altas y bajas y auditorías

**Fecha:** 2026-12-11 · **Pidió:** Dirección de Capital Humano

**Contexto.** Capital Humano pidió simplificar el tablero y enfocarlo en la nómina de agentes, las auditorías laborales y las altas y bajas. Pidió sacar el censo, el relevamiento de CV y las entrevistas, el informe de contratados y Medicina Laboral. Compartió con la cuenta de la DIA la planilla de la nómina, la de altas y bajas y la de auditorías.

**Decisión.**
- Se sacan las páginas Evaluaciones, Selección y Censo, y la parte de licencias médicas. «Asistencia» pasa a llamarse **Auditorías** (`/auditorias`) y muestra solo los controles del Departamento de Auditoría Laboral.
- Esas cuatro fuentes (`FUENTES_RETIRADAS` en `src/domain/fuentes.ts`) no aparecen en Datos y no se sincronizan. La lectura queda escrita, con sus tests, por si se vuelven a pedir. Sus tablas quedan vacías: nunca se cargaron con datos reales.
- Reubicaciones sigue en Movimientos: no estaba en la lista de lo que se saca.
- La planilla de la nómina y la de altas y bajas no se configuran como fuentes: la nómina, las altas y las bajas salen de Civitas (D-010), y los cortes de la planilla de la nómina ya están cargados.

**Consecuencias.** Si se vuelve a pedir alguna, se saca de `FUENTES_RETIRADAS` y se recupera su página del historial de git.

---

## D-014 · Sección Usuarios para quienes administran

**Fecha:** 2026-12-09 · **Pidió:** Dirección de Capital Humano · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** Con D-012, crear una cuenta o restablecer una contraseña pedía entrar a la VPS y correr un script.

**Decisión.**
- Las cuentas tienen una marca `administra`. Solo esas cuentas ven la sección **Usuarios**, en el menú de la cuenta. Ahí crean cuentas, restablecen contraseñas, dan o quitan la administración y activan o desactivan cuentas. Para el resto, la página responde «no existe».
- La contraseña temporal aparece una sola vez en pantalla, a quien administra, y no se guarda ni se registra.
- Nadie puede desactivar su propia cuenta ni quitarse la administración, y siempre queda al menos una cuenta activa que administra.
- Para cambiar la contraseña desde el menú de la cuenta hay que escribir la actual, con el mismo límite de intentos que el ingreso. Con la contraseña temporal no se pide.
- `npm run usuarios` sigue para la primera cuenta y para cuando nadie que administre puede entrar.

**Consecuencias.** Quien administra puede entrar como otra persona restableciéndole la contraseña: la persona se entera porque su contraseña deja de andar.

---

## D-013 · Sexo, edad, localidad y título del corte de Civitas salen del último corte subido a mano

**Fecha:** 2026-12-09 · **Pidió:** Dirección de Capital Humano

**Contexto.** El corte que se arma desde Civitas (D-010) trae solo datos laborales: la base no tiene sexo, fecha de nacimiento, localidad ni título a los que el usuario pueda acceder (docs/PEDIDOS.md #4). Con ese corte como el más nuevo, el tablero mostraba el total de agentes y nada del perfil.

**Decisión.**
- Al armar el corte de Civitas, a cada legajo se le copian sexo, fecha de nacimiento, localidad, título y función del último corte subido a mano donde aparece. La edad se calcula a la fecha del corte, y en altas y bajas, a la fecha del movimiento.
- Los legajos que no están en ningún corte subido a mano quedan sin esos datos. El aviso del corte dice cuántos son y de qué fecha es el último corte subido a mano.
- Subir un corte a mano vuelve a armar el de Civitas en la próxima sincronización. Cada mes también se vuelve a armar, para que la edad no quede vieja.

**Consecuencias.** No entra a la base ningún dato que no estuviera ya (D-004). Las altas nuevas aparecen sin perfil hasta el próximo corte subido a mano o hasta que Sistemas habilite la vista pedida.

---

## D-012 · Ingreso con usuario y contraseña propios del tablero

**Fecha:** 2026-12-09 · **Pidió:** Dirección de Capital Humano · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** Con D-011 se entraba con un usuario y contraseña compartido que pedía el navegador (nginx). Capital Humano pidió un ingreso de verdad. El estándar pide Ciudad Digital (Cidituc), que sigue sin estar pedido para este sistema (docs/PEDIDOS.md #3).

**Decisión.**
- El tablero tiene sus propias cuentas, como DimTest: correo, nombre y contraseña. Es una excepción al estándar 03 hasta que esté Cidituc. Reemplaza a D-003 y al `auth_basic` de D-011.
- Las cuentas las crea la DIA con `npm run usuarios` en la VPS. El script muestra una contraseña temporal una sola vez; al primer ingreso, la persona elige una propia (6 caracteres o más).
- Contraseñas con scrypt. Sesión en una cookie firmada (`__Host-`, HttpOnly, Secure, SameSite=Lax) que vence a los 60 minutos sin uso y a las 10 horas del ingreso. Restablecer, desactivar o cambiar la contraseña cierra las otras sesiones (`sesion_version`).
- Límite de intentos: 5 fallidos por cuenta o 20 por IP en 15 minutos. Los intentos se guardan 30 días. En el registro va solo el motivo del rechazo, nunca el correo ni la IP.
- Cada página y cada acción llaman a `exigirUsuario()`. `proxy.ts` solo redirige a `/ingresar` y renueva la cookie.
- La app no arranca en producción sin `SESSION_SECRET`. `ACCESO_SIN_LOGIN` deja de existir.
- Todas las cuentas ven y pueden hacer lo mismo. Si hace falta separar quién carga datos de quién solo mira, se agrega un rol.

**Alternativas descartadas.**
- Seguir con el usuario de nginx: es compartido, no dice quién entró y no se puede dar de baja a una sola persona.
- Esperar a Cidituc: deja a Capital Humano con el ingreso actual hasta entonces.

**Consecuencias.**
- El tablero guarda correo y nombre de quienes lo usan (empleados de Capital Humano, no agentes de la nómina).
- No hay «Olvidé mi contraseña»: la restablece la DIA. Cuando llegue Cidituc, se reemplaza este ingreso y se borran las tablas `usuarios` e `intentos_ingreso`.

---

## D-011 · El tablero corre en la VPS de la Dirección, con usuario y contraseña en nginx

**Fecha:** 2026-12-09 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** Capital Humano necesita usar el tablero sin esperar al ingreso con Ciudad Digital. D-003 no deja arrancar la app en producción sin login, salvo con `ACCESO_SIN_LOGIN=si`. El tablero muestra legajos y datos laborales, sin nombres (D-004).

**Decisión.**
- Corre en la VPS de la Dirección, con la misma forma que DimTest: usuario del sistema propio, pm2 bajo systemd, nginx con Let's Encrypt, versiones con vuelta atrás. Runbook en [DESPLIEGUE-VPS.md](DESPLIEGUE-VPS.md).
- La base va en el Postgres que ya tiene la VPS, que escucha solo en `127.0.0.1`, con base y usuario propios. La contraseña se genera en la VPS y no sale de ahí. El respaldo diario sigue la convención de la VPS (`/srv/respaldos`, 14 días).
- La app corre con `ACCESO_SIN_LOGIN=si`, pero todo el sitio pide usuario y contraseña en nginx (`auth_basic`, sobre HTTPS). Las contraseñas las crea quien administra el tablero, en la VPS.
- La sincronización corre en la VPS con cron (`npm run sincronizar`, cada hora de 7 a 20). `/api/cron/` no se expone.

**Alternativas descartadas.**
- Supabase: un servicio externo más para una base chica.
- Abrir el tablero sin usuario: cualquiera con la dirección vería la dotación por legajo.
- Esperar a Ciudad Digital: deja a Capital Humano sin tablero hasta entonces.

**Consecuencias.**
- Los respaldos quedan en la misma VPS: hay que bajar uno de vez en cuando.
- El usuario y contraseña de nginx es compartido: no dice quién entró. Cuando llegue Ciudad Digital, se saca `ACCESO_SIN_LOGIN` y el `auth_basic` (D-003).
- La VPS tiene que llegar al puerto de Civitas. Si Sistemas no lo habilita, la nómina se sube a mano.

---

## D-010 · La nómina, las altas y las bajas se leen directo de la base de Civitas

**Fecha:** 2026-12-09 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** Hasta ahora la nómina llegaba subiendo a mano el export de Civitas, y las altas y bajas desde planillas que también eran exports de Civitas. Sistemas dio acceso de lectura a la base de Civitas (SQL Server, base `GRH_TUCUMAN`). Antes de decidir se comparó, sin leer datos personales, la tabla `LEGAJO` con el corte del 02/12/2026:
- están los 4.549 legajos;
- coinciden en categoría, fecha de ingreso, agrupamiento y antigüedad;
- coinciden en lugar de trabajo (`CODI_17`) en 4.546 casos, en convenio en 4.544 y en repartición en 4.540. Las diferencias son cambios posteriores al corte.

La vista `v_legajos_personas`, que sugirió Sistemas, une datos de otra base (`personas_produccion`) a la que el usuario no tiene acceso.

**Decisión.**
- Civitas es una fuente automática más (`civitas`). Se lee con un usuario de solo lectura, con la conexión en el entorno (`CIVITAS_*`). La conexión va siempre cifrada.
- Se leen **solo** códigos y fechas laborales de `LEGAJO`, más los nombres de los catálogos:
  - `CONVENIO`;
  - `SECTORES` (repartición y su secretaría);
  - `secretarias_cabe` (los nombres completos, porque `secretarias` tiene solo abreviaturas);
  - `LUPAGO` (lugar de trabajo);
  - `MOTIBAJA`;
  - `LEGAJO_JRN`, el historial de `LEGAJO`: solo legajo, convenio, repartición y fecha, nunca la columna de usuario.
- Nunca se leen nombre, documento, CUIL, domicilio, CBU, sueldos, embargos ni familia, aunque el usuario los pueda ver. `IDPERSONA` se usa en memoria y se descarta, como el afiliado en D-008.
- **Quién está en la nómina:**
  - no tiene egreso, o lo tiene después del día de la lectura;
  - entró en alguna de las últimas liquidaciones (`FEUL_12` desde el mes anterior a la última), y
  - no es el segundo cargo de un docente (convenio 16) que ya está con otro legajo.

  Con esa regla salen los mismos legajos del export. Los convenios 5 y 17 quedan afuera solos, porque no se liquidan.
- **Un corte por mes:** cada lectura reemplaza el corte de Civitas del mes en curso, con la fecha del día. Al empezar el mes siguiente queda fijo y se arma uno nuevo. Los cortes guardan su origen (`archivo` o `civitas`). Un corte subido a mano no se pisa.
- **Altas y bajas** de los últimos tres años (desde el 1 de enero), por fecha de ingreso y de egreso, de los convenios que se cuentan en la dotación, sin el 16 ni el 17. Mientras Civitas esté en uso, las planillas de altas y bajas no se leen.
- **Bajas del convenio 5.** Civitas da de baja pasando el legajo al convenio 5 («pagos pendientes»), con egreso y motivo: de los 332 que salieron de la dotación entre el primer corte y el último, 296 están ahí. Esas bajas llevan el convenio y la repartición que tenía el legajo antes, sacados de `LEGAJO_JRN`. Contra los cortes, el convenio coincide en 286 de 286 y la repartición en 274.
- **Certificado.** El servidor usa el certificado que SQL Server genera solo, que no es de ninguna CA. `npm run civitas:certificado` lo lee una vez, lo guarda fuera del repositorio y el tablero lo comprueba en cada conexión. No hay opción para conectar sin comprobarlo.

**Alternativas descartadas.**
- Seguir con el .xlsx manual: depende de que alguien lo exporte y lo suba.
- Usar `v_legajos_personas`: el usuario no puede leerla, y trae nombre, documento y domicilio que no se usan.
- Un corte por cada lectura: con la tarea cada hora, el selector de cortes y Evolución se llenarían de puntos casi iguales.
- Conectar sin comprobar el certificado: cifra, pero no asegura con quién se habla.
- Esperar el certificado de Sistemas: el servidor no tiene otro que el autogenerado.

**Consecuencias.**
- Sexo, fecha de nacimiento, localidad, título y función están en `personas_produccion`. En los cortes de Civitas quedan vacíos, y las bajas no tienen edad. Para tenerlos hace falta que Sistemas arme una vista con legajo, sexo, fecha de nacimiento, localidad y título, sin nombre ni documento (docs/PEDIDOS.md #4).
- Los nombres de repartición son los de `SECTORES` de Civitas. En el 3 % de los agentes difieren un poco de los del export («DIRECCION GENERAL DE MUSEOS…» contra «DIRECCION DE MUSEOS…»), así que en Evolución una repartición puede cambiar de nombre entre el último corte manual y el primero de Civitas.
- El historial `LEGAJO_JRN` empieza en julio de 2025: las bajas anteriores quedan sin convenio (en la lectura del 09/12/2026, unas 1.000 de las 1.750 de los tres años; 169 desde 2025). La sincronización lo avisa.
- SQL Server regenera su certificado cada vez que se reinicia. Entonces la sincronización falla con «No se pudo comprobar el certificado…» y hay que volver a correr `npm run civitas:certificado`. La primera lectura confía en lo que responda el servidor: por eso se corre desde la red municipal y conviene comparar la huella con Sistemas.
- El usuario que hay hoy ve mucho más de lo necesario. Lo correcto es uno que vea solo esas seis tablas, o una vista propia para el tablero (docs/PEDIDOS.md #4).

---

## D-009 · Las planillas se leen con la cuenta de Google de la DIA, autorizada con OAuth

**Fecha:** 2026-12-03 · **Decidió:** Dirección de Inteligencia Artificial

**Contexto.** D-007 preveía una cuenta de servicio de Google para leer las planillas. La DIA ya tiene una cuenta de Google institucional propia, y una cuenta de servicio trae dos problemas:
- Su correo (`…@….iam.gserviceaccount.com`) es externo al dominio municipal. Si Workspace restringe compartir fuera del dominio, las planillas no se le pueden compartir.
- A las áreas les cuesta más compartir con una dirección desconocida que con la de la DIA.

**Decisión.**
- El tablero lee las planillas **como la cuenta de Google de la DIA**. La persona que la administra la autoriza una vez con `npm run google:autorizar` (cliente OAuth «App de escritorio», redirección a 127.0.0.1, PKCE). La contraseña solo se escribe en la página de Google.
- El permiso pedido es solo `spreadsheets.readonly` (más `openid email` para confirmar qué cuenta autorizó). El tablero no puede editar, borrar ni ver otros archivos de Drive.
- Lo que devuelve Google (refresh token) se guarda en `GOOGLE_OAUTH_TOKEN`, junto con `GOOGLE_OAUTH_CUENTA`, `GOOGLE_OAUTH_CLIENTE_ID` y `GOOGLE_OAUTH_CLIENTE_SECRETO`. Van en `.env.local` o en la configuración del servidor, nunca en el repositorio. El correo de la cuenta tampoco se escribe en el repositorio, que es público.
- El público de la pantalla de consentimiento es **Interno**. Si fuera Externo, la app tiene que estar publicada «En producción»: en «Prueba», Google vence el permiso a los 7 días.
- La cuenta de servicio de D-007 sigue soportada como alternativa. Si están configuradas las dos, gana la cuenta de la DIA.

**Alternativas descartadas.**
- Cuenta de servicio (D-007): queda como plan B, por la restricción de dominio.
- Reusar la credencial de otro sistema de la DIA: mezcla permisos de proyectos distintos y no se puede revocar por separado.

**Consecuencias.**
- Si cambia la contraseña de la cuenta, o alguien revoca el acceso desde la cuenta de Google, la sincronización falla con «La autorización … se revocó o venció» y hay que volver a correr `npm run google:autorizar`. Los datos ya leídos quedan.
- `GOOGLE_OAUTH_TOKEN` y `GOOGLE_OAUTH_CLIENTE_SECRETO` son secretos: juntos dan lectura de todas las planillas que la cuenta puede abrir. Se rotan revocando el acceso en la cuenta y autorizando de nuevo.
- Las planillas se comparten con la cuenta de la DIA como «Lector».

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

> La cuenta con la que se leen las planillas cambió en D-009: ahora es la cuenta de Google de la DIA, y la cuenta de servicio queda como alternativa.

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
