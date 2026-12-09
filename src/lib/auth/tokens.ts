// Token de sesión propio (jose, HS256; estándar DIA 03 §3). Sin `server-only` ni node:crypto:
// también lo usa src/proxy.ts.
import { jwtVerify, SignJWT, type JWTPayload } from "jose";

const EMISOR = "tablero-capital";
const AUDIENCIA = "tablero-capital:sesion";

/** 60 minutos sin actividad y 10 horas como máximo desde el ingreso (estándar DIA 03 §3). */
export const DURACION = { inactividad: 60 * 60, maximo: 10 * 3600 } as const;

const produccion = process.env.NODE_ENV === "production";

/** Con prefijo __Host- en producción: exige Secure, path=/ y sin Domain. */
export const COOKIE_SESION = produccion ? "__Host-tablero-capital" : "tablero-capital";

export function opcionesCookie() {
  return { httpOnly: true, secure: produccion, sameSite: "lax" as const, path: "/", maxAge: DURACION.maximo };
}

export interface DatosSesion extends JWTPayload {
  sub: string;
  /** sesion_version del usuario al ingresar: si cambia, la sesión deja de valer. */
  sv: number;
  /** Momento del ingreso (segundos), para el máximo de 10 horas. */
  inicio: number;
}

function clave(): Uint8Array {
  // El valor de desarrollo es público (está en el repositorio): en producción nunca se usa, así nadie
  // puede fabricar una sesión. src/lib/entorno.ts además impide arrancar sin la variable.
  const secreto = process.env.SESSION_SECRET;
  if (!secreto && produccion) throw new Error("SESSION_SECRET es obligatoria en producción.");
  return new TextEncoder().encode(secreto || "tablero-capital-secreto-de-desarrollo-local-no-usar");
}

export async function firmarSesion(datos: Pick<DatosSesion, "sub" | "sv" | "inicio">): Promise<string> {
  return new SignJWT(datos)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(EMISOR)
    .setAudience(AUDIENCIA)
    .setIssuedAt()
    .setExpirationTime(`${DURACION.inactividad}s`)
    .sign(clave());
}

/** Los datos de la sesión si el token es válido y no pasó el máximo desde el ingreso; si no, null. */
export async function verificarSesion(token: string | undefined): Promise<DatosSesion | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify<DatosSesion>(token, clave(), { issuer: EMISOR, audience: AUDIENCIA, algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.sv !== "number" || typeof payload.inicio !== "number") return null;
    if (Date.now() / 1000 - payload.inicio > DURACION.maximo) return null;
    return payload;
  } catch {
    return null;
  }
}
