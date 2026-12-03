# Fuentes automáticas (planillas de Google)

Además de la nómina de Civitas, que se sube a mano en **Datos**, el tablero lee solo las planillas de Google Sheets que ya usa Capital Humano. Las relevamos del Data Studio anterior el 03/12/2026. Las decisiones están en [DECISIONES.md](DECISIONES.md): D-007 (cómo se sincroniza), D-008 (qué se guarda) y D-009 (con qué cuenta se lee).

## Cómo funciona

1. Cada fuente tiene uno o más links de planillas, que se cargan en **Datos → Fuentes automáticas → Configurar planillas**.
2. El tablero las lee **con la cuenta de Google de la DIA**, con un permiso que solo deja leer planillas (D-009). Cada planilla tiene que estar compartida con esa cuenta como «Lector». No hace falta que sea pública, y nadie más gana acceso.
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

### 1. Conectar la cuenta de la DIA (una sola vez)

Lo hace alguien que pueda ingresar con la cuenta de Google de la DIA. Esa persona escribe la contraseña en la página de Google: el tablero no la ve ni la guarda.

**En Google Cloud** (console.cloud.google.com), ingresando con la cuenta de la DIA:

1. Elegir el proyecto de la DIA, o crear uno: `tablero-capital-humano`.
2. **APIs y servicios → Biblioteca → Google Sheets API → Habilitar.**
3. **Google Auth Platform → Público**: tipo **Interno**. Así solo pueden autorizar cuentas de `smt.gob.ar` y el permiso no vence. Si no aparece «Interno», elegir «Externo» y pasarla a **En producción**: en «Prueba», el permiso vence a los 7 días.
4. **Google Auth Platform → Clientes → Crear cliente**, tipo **App de escritorio**, nombre «Tablero de Capital Humano».
5. Copiar el ID y el secreto del cliente a `.env.local`:
   - `GOOGLE_OAUTH_CLIENTE_ID`
   - `GOOGLE_OAUTH_CLIENTE_SECRETO`

**En la computadora:**

```bash
npm run google:autorizar -- --cuenta <correo de la DIA> --probar <link de una planilla compartida>
```

1. El script muestra un link. Abrirlo, ingresar con la cuenta de la DIA y aceptar «Ver tus hojas de cálculo de Google».
2. El script guarda en `.env.local` el permiso (`GOOGLE_OAUTH_TOKEN`) y el correo (`GOOGLE_OAUTH_CUENTA`). Si se ingresó con otra cuenta, no guarda nada.
3. Con `--probar`, lee esa planilla para confirmar que anda.
4. Para el servidor, se copian las cuatro variables `GOOGLE_OAUTH_*` a su configuración. `GOOGLE_OAUTH_TOKEN` y `GOOGLE_OAUTH_CLIENTE_SECRETO` son secretas.

El permiso es `spreadsheets.readonly`: el tablero no puede escribir ni borrar nada en el Drive de la DIA, ni leer documentos que no sean planillas. Se puede revocar en cualquier momento desde la cuenta (myaccount.google.com → Seguridad → Conexiones con terceros). Si se revoca o cambia la contraseña, las fuentes quedan en error con ese aviso y hay que volver a correr el script.

**Alternativa:** el tablero también acepta una cuenta de servicio (`GOOGLE_CUENTA_SERVICIO_EMAIL` y `GOOGLE_CUENTA_SERVICIO_CLAVE`). Si están configuradas las dos formas, gana la cuenta de la DIA.

### 2. Compartir las planillas (lo hace Capital Humano)

Hay que hacerlo en cada planilla de la tabla de abajo:

1. **Compartir**.
2. Pegar el correo de la cuenta de la DIA, que aparece en Datos → Fuentes automáticas.
3. Elegir **Lector** y destildar «Notificar».

Hoy esas planillas no se pueden abrir desde la DIA. Por eso el tablero todavía no las puede leer. Si alguna ya está compartida con la cuenta de la DIA, alcanza con pegar su link.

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

En desarrollo, una fuente acepta además:

- `ejemplo:<fuente>:<n>`: las planillas inventadas de `src/domain/fuentes-ejemplo.ts`, con los mismos encabezados que las reales. **Cargar datos de ejemplo** las configura todas.
- `local:<archivo>.xlsx`: un archivo de `.local/fuentes/` (está en `.gitignore`), para probar con una planilla descargada.

En producción, las dos formas se rechazan.

## Si algo falla

| Mensaje en Datos | Qué hacer |
|---|---|
| «No se puede abrir la planilla. Compartila con … como «Lector»…» | Compartirla con ese correo, o revisar el link |
| «La Google Sheets API no está habilitada…» | Habilitarla en el proyecto de Google Cloud del cliente OAuth |
| «La autorización de … se revocó o venció» | Volver a correr `npm run google:autorizar` y copiar el token nuevo al servidor |
| «Ninguna hoja tiene las columnas de …» | El link es de otra planilla, o cambió el nombre de una columna obligatoria. Si cambió el nombre, se agrega el nuevo alias en `src/domain/fuentes.ts` |
| «Faltan columnas, que quedan sin dato: …» (aviso) | Se cargó igual, sin esos datos. Revisar si la columna cambió de nombre |
| «Falta conectar una cuenta de Google al tablero» | Seguir «Puesta en marcha», paso 1 |
| «Google rechazó el cliente OAuth» | Revisar `GOOGLE_OAUTH_CLIENTE_ID` y `GOOGLE_OAUTH_CLIENTE_SECRETO` |

Si cambia la forma de interpretar las planillas, hay que subir `VERSION_INTERPRETACION` en `src/features/sincronizacion/motor.ts`. Así la próxima lectura reescribe los datos aunque las planillas no hayan cambiado.
