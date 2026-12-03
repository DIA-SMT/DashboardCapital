// Lectura de planillas de Google Sheets, siempre de solo lectura (`spreadsheets.readonly`, D-007).
// Sin `server-only` ni alias: también lo usan los scripts `npm run sincronizar` y
// `npm run google:autorizar`. Sin librerías: fetch y node:crypto.
//
// Dos formas de conectarse (D-009). Si están las dos, gana la cuenta de usuario.
//   * Cuenta de usuario de la DIA, autorizada una vez con OAuth (`npm run google:autorizar`):
//     GOOGLE_OAUTH_CLIENTE_ID, GOOGLE_OAUTH_CLIENTE_SECRETO, GOOGLE_OAUTH_TOKEN y GOOGLE_OAUTH_CUENTA.
//   * Cuenta de servicio, con JWT firmado (como OrganizacionDia):
//     GOOGLE_CUENTA_SERVICIO_EMAIL y GOOGLE_CUENTA_SERVICIO_CLAVE.
// En los dos casos, cada planilla se comparte con el correo de la cuenta como «Lector».
import { createHash, createSign, randomBytes } from "node:crypto";
import type { Celda } from "../../domain/celdas.ts";
import type { Libro } from "../../domain/fuentes.ts";
import { ErrorLectura } from "./motor.ts";

export const ALCANCE_PLANILLAS = "https://www.googleapis.com/auth/spreadsheets.readonly";
export const URL_TOKEN = "https://oauth2.googleapis.com/token";
const URL_AUTORIZACION = "https://accounts.google.com/o/oauth2/v2/auth";
const URL_SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

export type CredencialGoogle =
  | { tipo: "usuario"; cuenta: string; clienteId: string; clienteSecreto: string; token: string }
  | { tipo: "servicio"; cuenta: string; clave: string };

type Entorno = Record<string, string | undefined>;

/** La credencial configurada, o null. La clave de la cuenta de servicio puede venir con los saltos de línea escritos como \n. */
export function credencialGoogle(env: Entorno = process.env): CredencialGoogle | null {
  const [clienteId, clienteSecreto, token, cuenta] = [env.GOOGLE_OAUTH_CLIENTE_ID, env.GOOGLE_OAUTH_CLIENTE_SECRETO, env.GOOGLE_OAUTH_TOKEN, env.GOOGLE_OAUTH_CUENTA].map((v) =>
    v?.trim(),
  );
  if (clienteId && clienteSecreto && token && cuenta) return { tipo: "usuario", cuenta, clienteId, clienteSecreto, token };
  const email = env.GOOGLE_CUENTA_SERVICIO_EMAIL?.trim();
  const clave = env.GOOGLE_CUENTA_SERVICIO_CLAVE?.replace(/\\n/g, "\n");
  return email && clave ? { tipo: "servicio", cuenta: email, clave } : null;
}

/** El correo con el que hay que compartir las planillas, si hay credencial. */
export const cuentaLectora = (env: Entorno = process.env) => credencialGoogle(env)?.cuenta ?? null;

const base64Url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

let cache: { valor: string; vence: number; clave: string } | undefined;
const claveCache = (c: CredencialGoogle) => createHash("sha256").update(c.tipo === "usuario" ? c.token : c.clave).digest("hex");

async function pedirToken(cuerpo: URLSearchParams, c: CredencialGoogle) {
  const r = await fetch(URL_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: cuerpo,
    signal: AbortSignal.timeout(20_000),
  });
  const datos = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (r.ok && datos.access_token) return { valor: datos.access_token, segundos: datos.expires_in ?? 3600 };
  if (c.tipo === "usuario" && datos.error === "invalid_grant") {
    throw new ErrorLectura(
      "google-autorizacion-vencida",
      `La autorización de ${c.cuenta} se revocó o venció (por ejemplo, porque cambió la contraseña). Hay que volver a autorizarla con npm run google:autorizar.`,
    );
  }
  if (c.tipo === "usuario" && (datos.error === "invalid_client" || datos.error === "unauthorized_client")) {
    throw new ErrorLectura("google-cliente-invalido", "Google rechazó el cliente OAuth. Revisá GOOGLE_OAUTH_CLIENTE_ID y GOOGLE_OAUTH_CLIENTE_SECRETO.");
  }
  throw new ErrorLectura("google-sin-acceso", `Google rechazó la conexión de ${c.cuenta}. Revisá la configuración de Google del servidor.`);
}

async function tokenDeAcceso(c: CredencialGoogle): Promise<string> {
  const clave = claveCache(c);
  if (cache && cache.clave === clave && cache.vence > Date.now() + 60_000) return cache.valor;
  let t: { valor: string; segundos: number };
  if (c.tipo === "usuario") {
    t = await pedirToken(new URLSearchParams({ grant_type: "refresh_token", refresh_token: c.token, client_id: c.clienteId, client_secret: c.clienteSecreto }), c);
  } else {
    const ahora = Math.floor(Date.now() / 1000);
    const cabecera = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const cuerpo = base64Url(JSON.stringify({ iss: c.cuenta, scope: ALCANCE_PLANILLAS, aud: URL_TOKEN, iat: ahora, exp: ahora + 3600 }));
    let firma: string;
    try {
      firma = createSign("RSA-SHA256").update(`${cabecera}.${cuerpo}`).sign(c.clave, "base64url");
    } catch {
      throw new ErrorLectura("clave-invalida", "La clave de la cuenta de servicio de Google no es válida. Revisá GOOGLE_CUENTA_SERVICIO_CLAVE.");
    }
    t = await pedirToken(new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cabecera}.${cuerpo}.${firma}` }), c);
  }
  cache = { valor: t.valor, vence: Date.now() + t.segundos * 1000, clave };
  return t.valor;
}

/**
 * El error para mostrar según la respuesta de la API. Google contesta 403 tanto si la planilla no
 * está compartida como si la Sheets API está apagada en el proyecto: se distinguen por el detalle.
 */
export function errorDeSheets(status: number, cuerpo: unknown, cuenta: string): ErrorLectura {
  const texto = JSON.stringify(cuerpo ?? "");
  if (status === 403 && /SERVICE_DISABLED|accessNotConfigured|has not been used|is disabled/i.test(texto)) {
    return new ErrorLectura(
      "sheets-api-apagada",
      "La Google Sheets API no está habilitada en el proyecto de Google Cloud del tablero. Hay que habilitarla (APIs y servicios → Biblioteca → Google Sheets API).",
    );
  }
  if (status === 403 && /insufficient.*scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(texto)) {
    return new ErrorLectura("google-sin-permiso", `La autorización de ${cuenta} no incluye leer planillas. Hay que volver a autorizarla con npm run google:autorizar.`);
  }
  if (status === 403 || status === 404) {
    return new ErrorLectura("planilla-sin-acceso", `No se puede abrir la planilla. Compartila con ${cuenta} como «Lector» y revisá que el link sea el correcto.`);
  }
  if (status === 429) return new ErrorLectura("google-limite", "Google Sheets pidió esperar (demasiadas lecturas seguidas). Probá de nuevo en unos minutos.");
  return new ErrorLectura("google-error", `Google Sheets respondió con un error (${status}). Probá de nuevo más tarde.`);
}

async function pedir<T>(url: string, c: CredencialGoogle): Promise<T> {
  const r = await fetch(url, { headers: { authorization: `Bearer ${await tokenDeAcceso(c)}` }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw errorDeSheets(r.status, await r.json().catch(() => null), c.cuenta);
  return (await r.json()) as T;
}

/**
 * Lee todas las hojas de una planilla. Los valores llegan sin formato (números como números y
 * fechas como serial de días, que `dia()` entiende), igual que de un .xlsx.
 */
export async function leerPlanillaGoogle(id: string, credencial = credencialGoogle()): Promise<Libro> {
  if (!credencial) {
    throw new ErrorLectura("sin-cuenta", "Falta conectar una cuenta de Google al tablero (docs/fuentes.md, «Puesta en marcha»).");
  }
  const meta = await pedir<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    `${URL_SHEETS}/${encodeURIComponent(id)}?fields=properties.title,sheets.properties.title`,
    credencial,
  );
  const titulos = meta.sheets.map((s) => s.properties.title);
  const rangos = titulos.map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'`)}`).join("&");
  const valores = await pedir<{ valueRanges: { values?: Celda[][] }[] }>(
    `${URL_SHEETS}/${encodeURIComponent(id)}/values:batchGet?${rangos}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    credencial,
  );
  return {
    titulo: meta.properties.title,
    hojas: titulos.map((nombre, i) => ({ nombre, filas: valores.valueRanges[i]?.values ?? [] })),
  };
}

// --- autorización de la cuenta de usuario (la usa scripts/google-autorizar.mjs) ------------

/** PKCE: un verificador al azar y su desafío (sha256), para que el código no sirva si se intercepta. */
export function parPkce() {
  const verificador = base64Url(randomBytes(48));
  return { verificador, desafio: base64Url(createHash("sha256").update(verificador).digest()) };
}

/** El link para que la cuenta de la DIA autorice al tablero a leer sus planillas. */
export function urlDeAutorizacion({ clienteId, redireccion, desafio, estado, cuenta }: { clienteId: string; redireccion: string; desafio: string; estado: string; cuenta?: string }) {
  const p = new URLSearchParams({
    client_id: clienteId,
    redirect_uri: redireccion,
    response_type: "code",
    // `openid email` solo para confirmar qué cuenta autorizó; el permiso sobre Drive es leer planillas.
    scope: `openid email ${ALCANCE_PLANILLAS}`,
    // Para recibir el token que no vence (refresh token), y pedirlo aunque ya se haya autorizado antes.
    access_type: "offline",
    prompt: "consent",
    code_challenge: desafio,
    code_challenge_method: "S256",
    state: estado,
  });
  if (cuenta) p.set("login_hint", cuenta);
  return `${URL_AUTORIZACION}?${p}`;
}

/** El correo del id_token que devuelve Google al canjear el código (llega directo de Google por TLS). */
export function correoDeIdToken(idToken: string | undefined): string | null {
  try {
    const cuerpo = JSON.parse(Buffer.from(idToken?.split(".")[1] ?? "", "base64url").toString("utf8")) as { email?: string; email_verified?: boolean };
    return cuerpo.email && cuerpo.email_verified !== false ? cuerpo.email : null;
  } catch {
    return null;
  }
}
