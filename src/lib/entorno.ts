import "server-only";
import { z } from "zod";
import { MINIMO_CRON_SECRET } from "./cron";

/**
 * Variables de entorno validadas al arrancar (src/instrumentation.ts).
 * Los mensajes nombran la variable, nunca el valor.
 *
 * Sin DATABASE_URL la app corre en modo local: PGlite en .local/pgdata. Así un
 * `npm run dev` recién clonado funciona sin configurar nada.
 */
const esquema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().url("DATABASE_URL tiene que ser una URL postgres://").optional(),
  DATABASE_SSL: z.enum(["requerido", "desactivado"]).optional(),
  // Firma la cookie de sesión (D-012). Obligatoria en producción: no hay valor por defecto.
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET tiene que tener al menos 32 caracteres (openssl rand -base64 48)").optional(),
  // Sincronización de planillas (D-007, D-009). Sin cuenta de Google, las fuentes de Google quedan en error.
  // Cuenta de usuario de la DIA, autorizada con `npm run google:autorizar`:
  GOOGLE_OAUTH_CLIENTE_ID: z.string().endsWith(".apps.googleusercontent.com", "GOOGLE_OAUTH_CLIENTE_ID tiene que ser el ID de cliente OAuth (termina en .apps.googleusercontent.com)").optional(),
  GOOGLE_OAUTH_CLIENTE_SECRETO: z.string().min(10, "GOOGLE_OAUTH_CLIENTE_SECRETO parece incompleto").optional(),
  GOOGLE_OAUTH_TOKEN: z.string().min(20, "GOOGLE_OAUTH_TOKEN parece incompleto: volvé a correr npm run google:autorizar").optional(),
  GOOGLE_OAUTH_CUENTA: z.string().email("GOOGLE_OAUTH_CUENTA tiene que ser el correo de la cuenta autorizada").optional(),
  // O una cuenta de servicio:
  GOOGLE_CUENTA_SERVICIO_EMAIL: z.string().email("GOOGLE_CUENTA_SERVICIO_EMAIL tiene que ser el correo de la cuenta de servicio").optional(),
  GOOGLE_CUENTA_SERVICIO_CLAVE: z.string().includes("PRIVATE KEY", { message: "GOOGLE_CUENTA_SERVICIO_CLAVE tiene que ser la clave privada (private_key del JSON)" }).optional(),
  // Base de Civitas, de solo lectura (D-010). Sin servidor, la fuente Civitas queda en error.
  CIVITAS_SERVIDOR: z.string().min(1).optional(),
  CIVITAS_PUERTO: z.coerce.number().int("CIVITAS_PUERTO tiene que ser un número de puerto").min(1).max(65535).optional(),
  CIVITAS_BASE: z.string().min(1).optional(),
  CIVITAS_USUARIO: z.string().min(1).optional(),
  CIVITAS_CONTRASENA: z.string().min(1).optional(),
  CIVITAS_CERTIFICADO: z.string().min(1).optional(),
  CIVITAS_NOMBRE_CERTIFICADO: z.string().min(1).optional(),
  CRON_SECRET: z.string().min(MINIMO_CRON_SECRET, `CRON_SECRET tiene que tener al menos ${MINIMO_CRON_SECRET} caracteres`).optional(),
  // Migue, el asistente con IA (D-017, estándar DIA 05). Sin clave, contesta con la guía y las cifras, sin modelo.
  OPENROUTER_API_KEY: z.string().min(8, "OPENROUTER_API_KEY no parece una clave de OpenRouter").optional(),
  OPENROUTER_MODEL: z.string().regex(/^[\w.-]+\/[\w.:-]+$/,"OPENROUTER_MODEL tiene que ser <proveedor>/<modelo>").default("openai/gpt-4o-mini"),
  OPENROUTER_URL: z.string().url("OPENROUTER_URL tiene que ser una URL").default("https://openrouter.ai/api/v1/chat/completions"),
  APP_URL: z.string().url("APP_URL tiene que ser la URL del tablero").optional(),
  MIGUE_TOPE_PERSONA: z.coerce.number().int().min(1).max(1000).default(20),
  MIGUE_TOPE_GLOBAL: z.coerce.number().int().min(1).max(100000).default(300),
  // Tablero de Migues de organizacionDIA: van las dos juntas o ninguna.
  MIGUE_API_KEY: z.string().min(8, "MIGUE_API_KEY no parece una clave del tablero de Migues").optional(),
  MIGUE_DASHBOARD_URL: z.string().url("MIGUE_DASHBOARD_URL tiene que ser una URL").optional(),
});

function leer() {
  const r = esquema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL || undefined,
    DATABASE_SSL: process.env.DATABASE_SSL || undefined,
    SESSION_SECRET: process.env.SESSION_SECRET || undefined,
    GOOGLE_OAUTH_CLIENTE_ID: process.env.GOOGLE_OAUTH_CLIENTE_ID?.trim() || undefined,
    GOOGLE_OAUTH_CLIENTE_SECRETO: process.env.GOOGLE_OAUTH_CLIENTE_SECRETO?.trim() || undefined,
    GOOGLE_OAUTH_TOKEN: process.env.GOOGLE_OAUTH_TOKEN?.trim() || undefined,
    GOOGLE_OAUTH_CUENTA: process.env.GOOGLE_OAUTH_CUENTA?.trim() || undefined,
    GOOGLE_CUENTA_SERVICIO_EMAIL: process.env.GOOGLE_CUENTA_SERVICIO_EMAIL?.trim() || undefined,
    GOOGLE_CUENTA_SERVICIO_CLAVE: process.env.GOOGLE_CUENTA_SERVICIO_CLAVE || undefined,
    CIVITAS_SERVIDOR: process.env.CIVITAS_SERVIDOR?.trim() || undefined,
    CIVITAS_PUERTO: process.env.CIVITAS_PUERTO?.trim() || undefined,
    CIVITAS_BASE: process.env.CIVITAS_BASE?.trim() || undefined,
    CIVITAS_USUARIO: process.env.CIVITAS_USUARIO?.trim() || undefined,
    CIVITAS_CONTRASENA: process.env.CIVITAS_CONTRASENA || undefined,
    CIVITAS_CERTIFICADO: process.env.CIVITAS_CERTIFICADO?.trim() || undefined,
    CIVITAS_NOMBRE_CERTIFICADO: process.env.CIVITAS_NOMBRE_CERTIFICADO?.trim() || undefined,
    CRON_SECRET: process.env.CRON_SECRET?.trim() || undefined,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY?.trim() || undefined,
    OPENROUTER_MODEL: process.env.OPENROUTER_MODEL?.trim() || undefined,
    OPENROUTER_URL: process.env.OPENROUTER_URL?.trim() || undefined,
    APP_URL: process.env.APP_URL?.trim() || undefined,
    MIGUE_TOPE_PERSONA: process.env.MIGUE_TOPE_PERSONA?.trim() || undefined,
    MIGUE_TOPE_GLOBAL: process.env.MIGUE_TOPE_GLOBAL?.trim() || undefined,
    MIGUE_API_KEY: process.env.MIGUE_API_KEY?.trim() || undefined,
    MIGUE_DASHBOARD_URL: process.env.MIGUE_DASHBOARD_URL?.trim() || undefined,
  });
  if (!r.success) {
    const variables = r.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`).join("; ");
    throw new Error(`Entorno mal configurado (${variables}). Revisá .env.example.`);
  }
  const e = r.data;
  const produccion = e.NODE_ENV === "production";
  const construyendo = process.env.NEXT_PHASE === "phase-production-build";
  // El tablero muestra datos de personal: sin la clave de las sesiones no arranca (D-012).
  if (produccion && !construyendo && !e.SESSION_SECRET) {
    throw new Error("Falta SESSION_SECRET: sin ella no se pueden firmar las sesiones y la app no arranca en producción (D-012).");
  }
  if (Boolean(e.GOOGLE_CUENTA_SERVICIO_EMAIL) !== Boolean(e.GOOGLE_CUENTA_SERVICIO_CLAVE)) {
    throw new Error("Entorno mal configurado: GOOGLE_CUENTA_SERVICIO_EMAIL y GOOGLE_CUENTA_SERVICIO_CLAVE van juntas. Revisá .env.example.");
  }
  // El token y la cuenta salen juntos de npm run google:autorizar, que necesita el cliente.
  if (Boolean(e.GOOGLE_OAUTH_TOKEN) !== Boolean(e.GOOGLE_OAUTH_CUENTA) || (e.GOOGLE_OAUTH_TOKEN && !(e.GOOGLE_OAUTH_CLIENTE_ID && e.GOOGLE_OAUTH_CLIENTE_SECRETO))) {
    throw new Error(
      "Entorno mal configurado: GOOGLE_OAUTH_TOKEN y GOOGLE_OAUTH_CUENTA van juntas y necesitan GOOGLE_OAUTH_CLIENTE_ID y GOOGLE_OAUTH_CLIENTE_SECRETO. Revisá .env.example.",
    );
  }
  const civitas = [e.CIVITAS_SERVIDOR, e.CIVITAS_USUARIO, e.CIVITAS_CONTRASENA];
  if (civitas.some(Boolean) && !civitas.every(Boolean)) {
    throw new Error("Entorno mal configurado: CIVITAS_SERVIDOR, CIVITAS_USUARIO y CIVITAS_CONTRASENA van juntas. Revisá .env.example.");
  }
  if (produccion && e.OPENROUTER_API_KEY && !e.OPENROUTER_URL.startsWith("https:")) {
    throw new Error("Entorno mal configurado: OPENROUTER_URL tiene que ser https en producción (la clave viaja en ese pedido).");
  }
  if (Boolean(e.MIGUE_API_KEY) !== Boolean(e.MIGUE_DASHBOARD_URL)) {
    throw new Error("Entorno mal configurado: MIGUE_API_KEY y MIGUE_DASHBOARD_URL van juntas (o ninguna, y no se reporta al tablero de Migues).");
  }
  return { ...e, produccion, modoLocal: !e.DATABASE_URL };
}

export const entorno = leer();
export const modoLocal = entorno.modoLocal;
