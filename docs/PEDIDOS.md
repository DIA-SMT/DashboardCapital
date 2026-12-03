# Pedidos para el Tablero de Capital Humano

Lo que el tablero necesita de otras áreas para avanzar.

## Seguimiento

| # | Pedido | Destinatario | Bloquea | Plan B | Enviado | Respondido | Verificado |
|---|---|---|---|---|---|---|---|
| 1 | Cuenta de servicio de Google de solo lectura | DIA (Google Cloud) | Que el tablero lea las planillas reales | Planillas de ejemplo en desarrollo | | | |
| 2 | Compartir las 8 planillas con la cuenta de servicio | Dirección de Capital Humano y las áreas dueñas de cada planilla | Movimientos, Asistencia, Evaluaciones, Selección y Censo con datos reales | Ninguno: sin acceso no hay datos | | | |
| 3 | Rama de la app en el login de Ciudad Digital | Equipo Cidituc | Salir a producción (D-003) | `ACCESO_SIN_LOGIN=si` solo para una demo en la red interna | | | |
| 4 | Acceso a Civitas (export programado o vista) | Sistemas | Que la nómina, las altas y las bajas se actualicen sin subir archivos | Carga manual del .xlsx en Datos | En trámite | | |

---

## 1. Cuenta de servicio de Google: para la DIA

**Qué:**
1. En el proyecto de Google Cloud de la DIA, crear la cuenta de servicio `tablero-capital-humano`, sin roles.
2. Habilitar la Google Sheets API.
3. Crear una clave JSON.

**Por qué:** el tablero lee las planillas con permiso de solo lectura (`spreadsheets.readonly`), sin que sean públicas (D-007).

**Para cuándo:** antes de pedir el #2, porque ese pedido necesita el correo de la cuenta.

**Cómo se verifica:**
1. Cargar `GOOGLE_CUENTA_SERVICIO_EMAIL` y `GOOGLE_CUENTA_SERVICIO_CLAVE`.
2. En Datos → Fuentes automáticas tiene que aparecer el correo.
3. Una planilla de prueba compartida con ese correo tiene que sincronizar sin error.

## 2. Compartir las planillas: para Capital Humano

**Qué:** compartir cada planilla como «Lector», sin notificar, con el correo de la cuenta de servicio. Después, pegar sus links en Datos → Fuentes automáticas. La lista de planillas y lo que se lee de cada una está en [fuentes.md](fuentes.md).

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
