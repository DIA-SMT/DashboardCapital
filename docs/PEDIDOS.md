# Pedidos para el Tablero de Capital Humano

Lo que el tablero necesita de otras áreas para avanzar.

## Seguimiento

| # | Pedido | Destinatario | Bloquea | Plan B | Enviado | Respondido | Verificado |
|---|---|---|---|---|---|---|---|
| 1 | Conectar la cuenta de Google de la DIA al tablero | DIA (quien administra la cuenta) | Que el tablero lea las planillas reales | Planillas de ejemplo en desarrollo | | | |
| 2 | Compartir las 8 planillas con la cuenta de la DIA | Dirección de Capital Humano y las áreas dueñas de cada planilla | Movimientos, Asistencia, Evaluaciones, Selección y Censo con datos reales | Ninguno: sin acceso no hay datos | | | |
| 3 | Rama de la app en el login de Ciudad Digital | Equipo Cidituc | Reemplazar las cuentas propias del tablero | Usuario y contraseña propios del tablero (D-012) | | | |
| 4 | Civitas: usuario propio del tablero y vista de datos personales mínimos (certificado fijo, opcional) | Sistemas | Sexo, edad, localidad y título en los cortes de Civitas; un usuario que ve solo lo necesario | Usuario de exploración; el certificado se fija con `npm run civitas:certificado` | | | |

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

## 4. Civitas: para Sistemas

El tablero ya lee la nómina, las altas y las bajas de la base `GRH_TUCUMAN` (D-010). Hoy lo hace con un usuario de exploración que puede ver mucho más de lo que hace falta. Pedimos dos cosas, y una tercera opcional:

**Qué:**
1. **Un usuario de solo lectura para el tablero** (por ejemplo `u_capitalhumano_lectura`), con permiso `SELECT` solo sobre:
   - `LEGAJO` (o una vista con sus columnas laborales);
   - `CONVENIO`, `SECTORES`, `secretarias_cabe`, `LUPAGO` y `MOTIBAJA`;
   - `LEGAJO_JRN` (o una vista con legajo, convenio, repartición y fecha), para las bajas.
2. **Una vista con legajo, sexo, fecha de nacimiento, localidad y título** (y función, si existe en Civitas), sin nombre, documento, CUIL ni domicilio. Hoy esos datos están en `personas_produccion`, que el usuario no puede leer.
3. **Opcional: un certificado fijo para el SQL Server.** Hoy usa el que genera solo, que cambia en cada reinicio. El tablero lo fija con `npm run civitas:certificado`, pero hay que repetirlo después de cada reinicio. Mientras tanto, nos sirve que nos confirmen la huella SHA-256 del certificado actual.

**Por qué:** sin la vista, los cortes que salen de Civitas no tienen pirámide de edad, reparto por sexo, localidad ni nivel de estudios. Con un usuario acotado, si algo se filtra, se filtra solo lo que el tablero usa.

**Cómo se verifica:**
1. Con el usuario nuevo en `CIVITAS_USUARIO`, «Sincronizar ahora» en Datos → Civitas termina sin error.
2. Con la vista, el aviso «Civitas no le da al tablero sexo, fecha de nacimiento…» desaparece. Para eso hay que sumar la vista a `src/features/sincronizacion/civitas.ts`.

Después de cambiar de usuario, conviene cambiar la contraseña de los usuarios que se usaron para explorar.
