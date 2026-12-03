// Autorización de las tareas programadas (estándar DIA 03 §129, mismo enfoque que CementerIA
// src/lib/cron/autorizacion.ts). Sin `server-only`: lo usan los tests.
import { createHash, timingSafeEqual } from "node:crypto";

/** Largo mínimo de CRON_SECRET (lo valida también src/lib/entorno.ts al arrancar). */
export const MINIMO_CRON_SECRET = 32;

/**
 * ¿El encabezado `Authorization` es `Bearer <secreto>`? En tiempo constante: se comparan los
 * sha256 de los dos textos, que miden siempre lo mismo (tampoco se filtra el largo del secreto).
 * Sin secreto configurado, nunca.
 */
export function cronAutorizado(authorization: string | null, secreto: string | undefined): boolean {
  const s = secreto?.trim();
  if (!s || s.length < MINIMO_CRON_SECRET || !authorization) return false;
  const esperado = createHash("sha256").update(`Bearer ${s}`).digest();
  const recibido = createHash("sha256").update(authorization).digest();
  return timingSafeEqual(esperado, recibido);
}
