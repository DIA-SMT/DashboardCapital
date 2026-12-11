import { z } from "zod";
import { LARGO_MAXIMO_INDICACIONES } from "@/features/migue/limites";

/**
 * Qué se le pide a un informe (D-017): el tema, el período, la secretaría y lo que conviene
 * destacar. Pura: la usan la acción, la página y los tests.
 */

export const TEMAS = {
  general: "Informe general",
  nomina: "Nómina de agentes",
  movimientos: "Altas y bajas de personal",
  auditorias: "Auditorías laborales",
} as const;
export type Tema = keyof typeof TEMAS;

export interface Alcance {
  tema: Tema;
  /** Para altas y bajas y auditorías: un año, o null para los últimos 12 meses. La nómina usa el último corte. */
  anio: number | null;
  secretaria: string | null;
  indicaciones: string;
}

const esquema = z.object({
  tema: z.enum(Object.keys(TEMAS) as [Tema, ...Tema[]], { error: "Elegí el tema del informe." }),
  anio: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "El período no es válido.")
    .transform((v) => (v ? Number(v) : null)),
  secretaria: z
    .string()
    .trim()
    .max(120, "La secretaría es demasiado larga.")
    .transform((v) => v || null),
  indicaciones: z.string().trim().max(LARGO_MAXIMO_INDICACIONES, `Las indicaciones tienen que tener hasta ${LARGO_MAXIMO_INDICACIONES} caracteres.`),
});

export function leerAlcance(datos: FormData): { ok: true; alcance: Alcance } | { ok: false; error: string } {
  const r = esquema.safeParse({
    tema: datos.get("tema") ?? "",
    anio: datos.get("anio") ?? "",
    secretaria: datos.get("secretaria") ?? "",
    indicaciones: String(datos.get("indicaciones") ?? "").replace(/\s+/g, " "),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisá los datos del informe." };
  return { ok: true, alcance: r.data };
}

/** El título del informe: «Altas y bajas de personal · 2025 · Secretaría de Salud». */
export function tituloDe(a: Alcance): string {
  const periodo = a.tema === "nomina" ? null : a.anio ? String(a.anio) : "últimos 12 meses";
  return [TEMAS[a.tema], periodo, a.secretaria].filter(Boolean).join(" · ").slice(0, 200);
}

/** Si el alcance guardado tiene la forma esperada (lo que vuelve de la base es jsonb). */
export function esAlcance(v: unknown): v is Alcance {
  const a = v as Partial<Alcance> | null;
  return (
    typeof a === "object" &&
    a !== null &&
    typeof a.tema === "string" &&
    a.tema in TEMAS &&
    (a.anio === null || typeof a.anio === "number") &&
    (a.secretaria === null || typeof a.secretaria === "string") &&
    typeof a.indicaciones === "string"
  );
}
