import "server-only";
import { z } from "zod";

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
  ACCESO_SIN_LOGIN: z.enum(["si"]).optional(),
});

function leer() {
  const r = esquema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL || undefined,
    DATABASE_SSL: process.env.DATABASE_SSL || undefined,
    ACCESO_SIN_LOGIN: process.env.ACCESO_SIN_LOGIN || undefined,
  });
  if (!r.success) {
    const variables = r.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`).join("; ");
    throw new Error(`Entorno mal configurado (${variables}). Revisá .env.example.`);
  }
  const e = r.data;
  const produccion = e.NODE_ENV === "production";
  const construyendo = process.env.NEXT_PHASE === "phase-production-build";
  // El tablero muestra datos de personal: sin ingreso con Ciudad Digital no se publica (D-003).
  if (produccion && !construyendo && !e.ACCESO_SIN_LOGIN) {
    throw new Error("La app todavía no tiene ingreso con Ciudad Digital (D-003) y no arranca en producción. Ver docs/DECISIONES.md.");
  }
  return { ...e, produccion, modoLocal: !e.DATABASE_URL };
}

export const entorno = leer();
export const modoLocal = entorno.modoLocal;
