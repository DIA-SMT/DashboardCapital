// Lectura de la base de Civitas (SQL Server, base GRH_TUCUMAN), siempre de solo lectura (D-010).
// Sin `server-only` ni alias: también lo usa el script `npm run sincronizar`.
//
// Trae solo lo que usa src/domain/civitas.ts: códigos y fechas laborales de cada legajo y los
// nombres de los catálogos. Nunca nombre, documento, CUIL, domicilio, CBU, sueldos ni embargos,
// aunque el usuario de la base pueda verlos.
import fs from "node:fs/promises";
import type { Celda } from "../../domain/celdas.ts";
import { ANIOS_DE_MOVIMIENTOS, HOJAS_CIVITAS } from "../../domain/civitas.ts";
import type { Libro } from "../../domain/fuentes.ts";
import { ErrorLectura } from "./motor.ts";

type Entorno = Record<string, string | undefined>;

export interface ConexionCivitas {
  servidor: string;
  puerto: number;
  base: string;
  usuario: string;
  contrasena: string;
  /**
   * Archivo .pem con el certificado del servidor (o de su CA), si no es de una CA pública. El
   * certificado siempre se comprueba: con `npm run civitas:certificado` se fija el del servidor.
   */
  certificado: string | null;
  /** El nombre que figura en el certificado, si no es el del servidor (por ejemplo, el nombre interno). */
  nombreCertificado: string | null;
}

/** La conexión configurada, o null si falta alguna variable. */
export function conexionCivitas(env: Entorno = process.env): ConexionCivitas | null {
  const [servidor, usuario, contrasena] = [env.CIVITAS_SERVIDOR, env.CIVITAS_USUARIO, env.CIVITAS_CONTRASENA].map((v) => v?.trim());
  if (!servidor || !usuario || !contrasena) return null;
  return {
    servidor,
    puerto: Number(env.CIVITAS_PUERTO?.trim() || 1433),
    base: env.CIVITAS_BASE?.trim() || "GRH_TUCUMAN",
    usuario,
    contrasena,
    certificado: env.CIVITAS_CERTIFICADO?.trim() || null,
    nombreCertificado: env.CIVITAS_NOMBRE_CERTIFICADO?.trim() || null,
  };
}

/** Las consultas, una por hoja. Los alias son los encabezados de HOJAS_CIVITAS. */
export function consultasCivitas(desde: string): Record<keyof typeof HOJAS_CIVITAS, string> {
  const d = (col: string) => `convert(char(10), ${col}, 23)`;
  return {
    // Los legajos que pueden estar en la nómina (sin egreso) o en las altas y bajas del período.
    LEGAJOS: `select LEGA_12 as LEGAJO, IDPERSONA as PERSONA, CODI_02 as CONVENIO, CODI_03 as REGIMEN, CODI_07 as SECTOR, CODI_17 as LUGAR,
                     CODI_10 as CATEGORIA, A_CODI as AGRUPAMIENTO, ANTA_12 as ANTIGUEDAD, ${d("FING_12")} as INGRESO, ${d("FEGR_12")} as EGRESO,
                     ${d("FFIC_12")} as FIN_CONTRATO, ${d("FEUL_12")} as ULTIMA_LIQUIDACION, CODI_29 as MOTIVO_BAJA
                from dbo.LEGAJO
               where FEGR_12 is null or FEGR_12 >= '${desde}' or FING_12 >= '${desde}'
               order by LEGA_12`,
    CONVENIOS: "select CODI_02 as CODIGO, DETA_02 as NOMBRE from dbo.CONVENIO order by 1",
    SECTORES: "select CODI_07 as CODIGO, DETA_07 as NOMBRE, SEC_12 as SECRETARIA from dbo.SECTORES order by 1",
    // `secretarias_cabe` tiene los nombres completos; `secretarias` solo abreviaturas.
    SECRETARIAS: "select sec_12 as CODIGO, deta_12 as NOMBRE from dbo.secretarias_cabe order by 1",
    LUGARES: "select CODI_17 as CODIGO, DETA_17 as NOMBRE from dbo.LUPAGO order by 1",
    MOTIVOS_BAJA: "select CODI_29 as CODIGO, DETA_29 as NOMBRE from dbo.MOTIBAJA order by 1",
    // Las bajas se registran pasando el legajo al convenio 5: el historial (LEGAJO_JRN) dice qué
    // convenio y repartición tenía antes. Solo esas columnas; nunca la de usuario.
    ANTERIOR_A_LA_BAJA: `select LEGAJO, CONVENIO, SECTOR from (
                           select j.LEGA_12 as LEGAJO, j.CODI_02 as CONVENIO, j.CODI_07 as SECTOR,
                                  row_number() over (partition by j.LEGA_12 order by j.fecha_hora desc) as n
                             from dbo.LEGAJO_JRN j
                            where j.CODI_02 <> 5
                              and j.LEGA_12 in (select LEGA_12 from dbo.LEGAJO where CODI_02 = 5 and FEGR_12 >= '${desde}')
                         ) x
                        where n = 1
                        order by LEGAJO`,
  };
}

const celda = (v: unknown): Celda =>
  v === null || v === undefined ? null : typeof v === "number" || typeof v === "string" || typeof v === "boolean" || v instanceof Date ? v : String(v);

/** Traduce los errores del driver a un mensaje para Capital Humano, sin datos de conexión. */
function errorDe(error: unknown): ErrorLectura {
  const e = error as { code?: string; number?: number; originalError?: { info?: { number?: number } } };
  const numero = e.number ?? e.originalError?.info?.number;
  if (e.code === "ELOGIN") return new ErrorLectura("civitas-login", "Civitas rechazó el usuario o la contraseña configurados. Revisá CIVITAS_USUARIO y CIVITAS_CONTRASENA.");
  if (numero === 229) return new ErrorLectura("civitas-permiso", "El usuario de Civitas no tiene permiso para leer alguna de las tablas que usa el tablero (docs/fuentes.md, «Civitas»).");
  if (e.code === "ESOCKET" || e.code === "ETIMEOUT") {
    const certificado = /certificate|self[- ]signed/i.test(error instanceof Error ? error.message : "");
    return new ErrorLectura(
      certificado ? "civitas-certificado" : "civitas-conexion",
      certificado
        ? "No se pudo comprobar el certificado del servidor de Civitas. Si se reinició SQL Server, cambió: hay que volver a fijarlo con npm run civitas:certificado (docs/fuentes.md, «Civitas»)."
        : "No se pudo conectar con el servidor de Civitas. Puede estar caído o no ser accesible desde donde corre el tablero.",
    );
  }
  return new ErrorLectura("civitas-error", "Falló la lectura de Civitas. Revisá el registro del servidor.");
}

/**
 * Lee las tablas de Civitas como un libro con una hoja por tabla. `hoy` (AAAA-MM-DD) define desde
 * cuándo se traen altas y bajas.
 */
export async function leerCivitas(hoy: string, conexion: ConexionCivitas | null = conexionCivitas()): Promise<Libro> {
  if (!conexion) {
    throw new ErrorLectura("civitas-sin-configurar", "Falta configurar la conexión a Civitas (CIVITAS_SERVIDOR, CIVITAS_USUARIO y CIVITAS_CONTRASENA).");
  }
  let ca: string | undefined;
  if (conexion.certificado) {
    try {
      ca = await fs.readFile(/*turbopackIgnore: true*/ conexion.certificado, "utf8");
    } catch {
      throw new ErrorLectura("civitas-certificado", "No se pudo leer el archivo de CIVITAS_CERTIFICADO.");
    }
  }
  const { default: mssql } = await import("mssql");
  const pool = new mssql.ConnectionPool({
    server: conexion.servidor,
    port: conexion.puerto,
    database: conexion.base,
    user: conexion.usuario,
    password: conexion.contrasena,
    options: {
      encrypt: true,
      trustServerCertificate: false,
      ...(ca ? { cryptoCredentialsDetails: { ca } } : {}),
      ...(conexion.nombreCertificado ? { serverName: conexion.nombreCertificado } : {}),
      readOnlyIntent: true,
      appName: "tablero-capital-humano",
    },
    connectionTimeout: 20_000,
    requestTimeout: 120_000,
    pool: { max: 1, min: 0 },
  });
  try {
    await pool.connect();
    const desde = `${Number(hoy.slice(0, 4)) - ANIOS_DE_MOVIMIENTOS}-01-01`;
    const hojas = [];
    for (const [nombre, consulta] of Object.entries(consultasCivitas(desde))) {
      const { recordset } = await pool.request().query(consulta);
      const encabezados = HOJAS_CIVITAS[nombre as keyof typeof HOJAS_CIVITAS];
      hojas.push({ nombre, filas: [[...encabezados], ...recordset.map((r: Record<string, unknown>) => encabezados.map((e) => celda(r[e])))] });
    }
    return { titulo: `Civitas · ${conexion.base}`, hojas };
  } catch (error) {
    throw errorDe(error);
  } finally {
    await pool.close().catch(() => {});
  }
}
