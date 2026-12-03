// Lectura de planillas de Google Sheets con una cuenta de servicio de solo lectura (D-007).
// Sin `server-only` ni alias: también lo usa el script `npm run sincronizar`. Mismo enfoque que
// OrganizacionDia (lib/drive/service-account.ts): JWT firmado con node:crypto, sin librerías.
//
// Para que una planilla se pueda leer, hay que compartirla con el correo de la cuenta de
// servicio como «Lector». No hace falta que sea pública.
import { createSign } from "node:crypto";
import type { Celda } from "../../domain/celdas.ts";
import type { Libro } from "../../domain/fuentes.ts";
import { ErrorLectura } from "./motor.ts";

const ALCANCE = "https://www.googleapis.com/auth/spreadsheets.readonly";
const URL_TOKEN = "https://oauth2.googleapis.com/token";
const URL_SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

export interface CuentaServicio {
  email: string;
  clave: string;
}

/** La cuenta de servicio configurada, o null. La clave puede venir con los saltos de línea escritos como \n. */
export function cuentaServicio(env: Record<string, string | undefined> = process.env): CuentaServicio | null {
  const email = env.GOOGLE_CUENTA_SERVICIO_EMAIL?.trim();
  const clave = env.GOOGLE_CUENTA_SERVICIO_CLAVE?.replace(/\\n/g, "\n");
  return email && clave ? { email, clave } : null;
}

const base64Url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

let token: { valor: string; vence: number; email: string } | undefined;

async function tokenDeAcceso(cuenta: CuentaServicio): Promise<string> {
  if (token && token.email === cuenta.email && token.vence > Date.now() + 60_000) return token.valor;
  const ahora = Math.floor(Date.now() / 1000);
  const cabecera = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const cuerpo = base64Url(JSON.stringify({ iss: cuenta.email, scope: ALCANCE, aud: URL_TOKEN, iat: ahora, exp: ahora + 3600 }));
  let firma: string;
  try {
    firma = createSign("RSA-SHA256").update(`${cabecera}.${cuerpo}`).sign(cuenta.clave, "base64url");
  } catch {
    throw new ErrorLectura("clave-invalida", "La clave de la cuenta de servicio de Google no es válida. Revisá GOOGLE_CUENTA_SERVICIO_CLAVE.");
  }
  const r = await fetch(URL_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cabecera}.${cuerpo}.${firma}` }),
    signal: AbortSignal.timeout(20_000),
  });
  const datos = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!r.ok || !datos.access_token) throw new ErrorLectura("google-sin-acceso", "Google rechazó la cuenta de servicio. Revisá el correo y la clave configurados.");
  token = { valor: datos.access_token, vence: Date.now() + (datos.expires_in ?? 3600) * 1000, email: cuenta.email };
  return token.valor;
}

async function pedir<T>(url: string, cuenta: CuentaServicio): Promise<T> {
  const r = await fetch(url, { headers: { authorization: `Bearer ${await tokenDeAcceso(cuenta)}` }, signal: AbortSignal.timeout(60_000) });
  if (r.status === 403 || r.status === 404) {
    throw new ErrorLectura(
      "planilla-sin-acceso",
      `No se puede abrir la planilla. Compartila con ${cuenta.email} como «Lector» y revisá que el link sea el correcto.`,
    );
  }
  if (!r.ok) throw new ErrorLectura("google-error", `Google Sheets respondió con un error (${r.status}). Probá de nuevo más tarde.`);
  return (await r.json()) as T;
}

/**
 * Lee todas las hojas de una planilla. Los valores llegan sin formato (números como números y
 * fechas como serial de días, que `dia()` entiende), igual que de un .xlsx.
 */
export async function leerPlanillaGoogle(id: string, cuenta = cuentaServicio()): Promise<Libro> {
  if (!cuenta) {
    throw new ErrorLectura(
      "sin-cuenta",
      "Falta configurar la cuenta de servicio de Google (GOOGLE_CUENTA_SERVICIO_EMAIL y GOOGLE_CUENTA_SERVICIO_CLAVE).",
    );
  }
  const meta = await pedir<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    `${URL_SHEETS}/${encodeURIComponent(id)}?fields=properties.title,sheets.properties.title`,
    cuenta,
  );
  const titulos = meta.sheets.map((s) => s.properties.title);
  const rangos = titulos.map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'`)}`).join("&");
  const valores = await pedir<{ valueRanges: { values?: Celda[][] }[] }>(
    `${URL_SHEETS}/${encodeURIComponent(id)}/values:batchGet?${rangos}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    cuenta,
  );
  return {
    titulo: meta.properties.title,
    hojas: titulos.map((nombre, i) => ({ nombre, filas: valores.valueRanges[i]?.values ?? [] })),
  };
}
