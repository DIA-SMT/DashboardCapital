# Fuentes automáticas (planillas de Google)

Además de la nómina de Civitas, que se sube a mano en **Datos**, el tablero lee solo las planillas de Google Sheets que ya usa Capital Humano. Las relevamos del Data Studio anterior el 03/12/2026. Las decisiones están en [DECISIONES.md](DECISIONES.md): D-007 (cómo se sincroniza) y D-008 (qué se guarda).

## Cómo funciona

1. Cada fuente tiene uno o más links de planillas, que se cargan en **Datos → Fuentes automáticas → Configurar planillas**.
2. El tablero las lee con una **cuenta de servicio de Google de solo lectura**. Cada planilla tiene que estar compartida con el correo de esa cuenta como «Lector». No hace falta que sea pública, y nadie más gana acceso.
3. Cada lectura:
   - toma **todas las hojas** de la planilla;
   - reconoce las columnas **por su encabezado, no por su posición**, así que se pueden reordenar o agregar columnas;
   - **reemplaza** los datos de esa fuente. La planilla es la fuente de verdad: si se corrige una fila, se corrige en el tablero.
4. Si la planilla no cambió desde la última lectura, no se escribe nada («Sin cambios»).
5. Si una lectura falla (sin permiso, link equivocado, columnas que no están), **quedan los datos anteriores** y la fuente se marca «Con error», con el motivo, en Datos.
6. Se lee:
   - sola, cada vez que corre la tarea programada (ver abajo);
   - cuando se toca **Sincronizar ahora** o **Guardar y sincronizar**.

Cada lectura queda registrada en la tabla `sincronizaciones`, que se ve en Datos → «Últimas sincronizaciones».

## Puesta en marcha

### 1. Cuenta de servicio (la crea la DIA, una sola vez)

1. En Google Cloud, en el proyecto de la DIA, crear la cuenta de servicio `tablero-capital-humano`, sin roles.
2. Habilitar la **Google Sheets API** en ese proyecto.
3. Crear una clave JSON para la cuenta. Guardarla en el gestor de secretos y no en el repositorio.
4. Cargar dos variables en el servidor:
   - `GOOGLE_CUENTA_SERVICIO_EMAIL` = `client_email` del JSON;
   - `GOOGLE_CUENTA_SERVICIO_CLAVE` = `private_key` del JSON, con los `\n` tal cual.

El alcance es `spreadsheets.readonly`: la app no puede escribir ni borrar nada en Drive.

### 2. Compartir las planillas (lo hace Capital Humano)

Hay que hacerlo en cada planilla de la tabla de abajo:

1. **Compartir**.
2. Pegar el correo de la cuenta de servicio, que aparece en Datos → Fuentes automáticas.
3. Elegir **Lector** y destildar «Notificar».

Hoy esas planillas no están compartidas ni con la cuenta de la DIA. Por eso el tablero todavía no las puede leer.

### 3. Pegar los links

En **Datos → Fuentes automáticas**, en cada fuente: **Configurar planillas**, pegar el link (uno por línea) y **Guardar y sincronizar**.

### 4. Tarea programada

La ruta `GET /api/cron/sincronizar` sincroniza todas las fuentes. Pide el encabezado `Authorization: Bearer <CRON_SECRET>`, con un `CRON_SECRET` de al menos 32 caracteres; sin él responde 401. Responde 500 si alguna fuente falló, para que se vea en el panel de la tarea.

| Dónde se despliegue | Cómo |
|---|---|
| Vercel | `vercel.json` con `{ "crons": [{ "path": "/api/cron/sincronizar", "schedule": "0 10 * * *" }] }`. En Hobby, una vez por día: `0 10 * * *` UTC son las 07:00 en Tucumán |
| Servidor municipal | Un timer de systemd que corra `npm run sincronizar`, o `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/sincronizar`, cada hora de 7 a 20 |

Es idempotente: correrla dos veces seguidas no cambia nada.

## Qué se lee de cada planilla

Las columnas se reconocen sin importar mayúsculas, tildes ni signos. Las marcadas con * son obligatorias: sin ellas, la hoja no se reconoce.

| Fuente | Planilla | Columnas que se leen | Lo que se descarta |
|---|---|---|---|
| Altas | ALTAS (export de Civitas) | Legajo*, Ingreso*, Conv., CONVENIO, Categoria, Cod., Repartición, Secretaría, EDAD | Nombre, Cuil, fecha de fin de contrato |
| Bajas | BAJAS (export de Civitas) | Legajo*, Ingreso*, Egreso*, MotivoBaja, CodBaja, TIEMPO TRABAJADO, más las de Altas | Nombre, Cuil |
| Reubicaciones | LISTADO REUBICACION | LEGAJO*, ORIGEN*, DESTINO*, SECRETARIA ORIGEN/DESTINO, CONVENIO, SEXO, EDAD, MOTIVO, ESTADO, SOLICITA, FECHA INICIO, FECHA INSTRUMENTO | Apellido y nombre, expediente, instrumento, observación |
| Controles de personal | INDICADORES AUDITORIAS | FECHA*, AUDITADOS*, PRESENTES, AUSENTES, HORA, TURNO, TIPO, LUGAR, COD. REP., REPARTICION, SECRETARIA, CUMPLIO HORARIO, FIN DE SEMANA y las columnas de códigos de novedad (B1, D1-D3, L14, K…) | Nombres de quienes auditaron |
| Licencias médicas | DB_…_DataBase de Medicina Laboral (una por período) | Fecha Desde*, Denominación*, Fecha Hasta, Fecha Parte, Cod. Novedad, Rep., Dias Laborables, Cant. Hs. | Apellido y nombre, n.° de afiliado (se usa solo para no contar dos veces un parte repetido entre planillas), descripción, observaciones |
| Evaluaciones | INFORME CONTRATADOS (HISTORICO_EVALUACIONES y hojas por período) | LEGAJO*, PERIODO (o el nombre de la hoja), EVALUADO, PUNTAJE, NOTA, FUE RECONTRATADO, REPARTICION, SECRETARIA, CONVENIO, FUNCION, faltas, llegadas tarde y el puntaje de cada competencia | Apellido y nombre, discapacidad, certificado de antecedentes, abandono de trabajo, observaciones |
| Selección de personal | RELEVAMIENTO DE CURRICULUM y ENTREVISTAS EN D.C.H. (una planilla por proceso) | ENTREVISTADO*, CONTESTADO, APLICA, TENTATIVO, PASAN, SEXO, EDAD, NIVEL EDUCATIVO, LOCALIDAD, PROMEDIO | Todo lo nominal: nombre, DNI, correo, teléfonos, fecha de nacimiento, CV. **Solo se guardan conteos** |
| Censo 2024 | CENSO MUNICIPAL TUCUMAN 2024 | SEXO*, NIVEL EDUCATIVO*, EDAD o FECHA DE NACIMIENTO, MODALIDAD, MUNICIPIO (domicilio real), ESTADO CIVIL, DISCAPACIDAD (solo sí o no), OTRO TRABAJO (solo sí o no), HORARIO, REPARTICION | Domicilios, título, institución, tipo de discapacidad, tipo de otro trabajo. **Solo se guardan conteos** |

Del censo se usa la hoja con más respuestas, porque la planilla tiene dos copias (Hoja1 y Sheet1). De cada proceso de selección, la hoja con más filas: las otras son vistas de la misma lista.

## Dónde se ven

| Página | Fuentes |
|---|---|
| Movimientos | Altas, Bajas, Reubicaciones |
| Asistencia | Controles de personal, Licencias médicas |
| Evaluaciones | Evaluaciones |
| Selección | Selección de personal |
| Censo | Censo 2024 |

Las **altas y bajas de Movimientos** salen de las planillas de Civitas, con fecha y motivo. Las de **Evolución** salen de comparar los legajos de un corte con los del anterior. Pueden no coincidir: un pase entre convenios aparece en Evolución y no en las planillas.

## En desarrollo

Sin cuenta de servicio, una fuente acepta además:

- `ejemplo:<fuente>:<n>`: las planillas inventadas de `src/domain/fuentes-ejemplo.ts`, con los mismos encabezados que las reales. **Cargar datos de ejemplo** las configura todas.
- `local:<archivo>.xlsx`: un archivo de `.local/fuentes/` (está en `.gitignore`), para probar con una planilla descargada.

En producción, las dos formas se rechazan.

## Si algo falla

| Mensaje en Datos | Qué hacer |
|---|---|
| «No se puede abrir la planilla. Compartila con … como «Lector»…» | Compartirla con ese correo, o revisar el link |
| «Ninguna hoja tiene las columnas de …» | El link es de otra planilla, o cambió el nombre de una columna obligatoria. Si cambió el nombre, se agrega el nuevo alias en `src/domain/fuentes.ts` |
| «Faltan columnas, que quedan sin dato: …» (aviso) | Se cargó igual, sin esos datos. Revisar si la columna cambió de nombre |
| «Falta configurar la cuenta de servicio de Google» | Cargar `GOOGLE_CUENTA_SERVICIO_EMAIL` y `GOOGLE_CUENTA_SERVICIO_CLAVE` en el servidor |
| «Google rechazó la cuenta de servicio» | La clave es incorrecta, se revocó, o la Sheets API no está habilitada |

Si cambia la forma de interpretar las planillas, hay que subir `VERSION_INTERPRETACION` en `src/features/sincronizacion/motor.ts`. Así la próxima lectura reescribe los datos aunque las planillas no hayan cambiado.
