# Pedidos para el Tablero de Capital Humano

Lo que el tablero necesita de otras áreas para avanzar.

## Seguimiento

| # | Pedido | Destinatario | Bloquea | Plan B | Enviado | Respondido | Verificado |
|---|---|---|---|---|---|---|---|
| 1 | Conectar la cuenta de Google de la DIA al tablero | DIA (quien administra la cuenta) | Que el tablero lea las planillas reales | Planillas de ejemplo en desarrollo | | | |
| 2 | Compartir las 8 planillas con la cuenta de la DIA | Dirección de Capital Humano y las áreas dueñas de cada planilla | Movimientos, Asistencia, Evaluaciones, Selección y Censo con datos reales | Ninguno: sin acceso no hay datos | | | |
| 3 | Rama de la app en el login de Ciudad Digital | Equipo Cidituc | Salir a producción (D-003) | `ACCESO_SIN_LOGIN=si` solo para una demo en la red interna | | | |
| 4 | Acceso a Civitas (export programado o vista) | Sistemas | Que la nómina, las altas y las bajas se actualicen sin subir archivos | Carga manual del .xlsx en Datos | En trámite | | |

---

## 1. Conectar la cuenta de Google de la DIA: para la DIA

**Qué** (paso a paso en [fuentes.md](fuentes.md), «Puesta en marcha»):
1. Con la cuenta de la DIA, en Google Cloud: habilitar la Google Sheets API, configurar la pantalla de consentimiento como **Interno** y crear un cliente OAuth de tipo «App de escritorio».
2. Poner su ID y su secreto en `.env.local` (`GOOGLE_OAUTH_CLIENTE_ID` y `GOOGLE_OAUTH_CLIENTE_SECRETO`).
3. Correr `npm run google:autorizar -- --cuenta <correo de la DIA>`, ingresar en Google con la cuenta y aceptar «Ver tus hojas de cálculo».

**Por qué:** el tablero lee las planillas con permiso de solo lectura (`spreadsheets.readonly`), sin que sean públicas (D-007, D-009).

**Para cuándo:** antes de pegar los links del #2. El pedido de compartir se puede mandar ya, porque el correo de la cuenta se conoce.

**Cómo se verifica:**
1. El script termina con «✓ Cuenta conectada».
2. En Datos → Fuentes automáticas aparece el correo de la cuenta.
3. Con `--probar <link>` y una planilla compartida con la cuenta, el script lee su título sin error.

## 2. Compartir las planillas: para Capital Humano

**Qué:** compartir cada planilla como «Lector», sin notificar, con el correo de la cuenta de Google de la DIA. Después, pegar sus links en Datos → Fuentes automáticas. La lista de planillas y lo que se lee de cada una está en [fuentes.md](fuentes.md).

**Por qué:** hoy la cuenta de la DIA no puede abrir esas planillas. El Data Studio las lee con el acceso de quien lo armó.

**Cómo se verifica:** las ocho fuentes en «Al día» en Datos, y las páginas Movimientos, Asistencia, Evaluaciones, Selección y Censo con datos.

### Datos a completar

| Fuente | Planilla | Dueño | Compartida |
|---|---|---|---|
| Altas | ALTAS | | |
| Bajas | BAJAS | | |
| Reubicaciones | LISTADO REUBICACION | | |
| Controles de personal | INDICADORES AUDITORIAS | Depto. de Auditoría Laboral | |
| Licencias médicas | DB_…_DataBase (una por período) | Medicina Laboral | |
| Evaluaciones | INFORME CONTRATADOS | | |
| Selección de personal | RELEVAMIENTO DE CURRICULUM, ENTREVISTAS EN D.C.H. | | |
| Censo 2024 | CENSO MUNICIPAL TUCUMAN 2024 | | |
