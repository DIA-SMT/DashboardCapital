import "server-only";
import { z } from "zod";
import { esGrupo, type Grupo } from "@/domain/dotacion";
import type { Consulta } from "@/lib/db";

/** Lo que llega en la URL (?corte=2026-12-02&secretaria=…&reparticion=242&convenio=CONTRATADO). */
const esquema = z.object({
  corte: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  secretaria: z.string().trim().min(1).max(120).optional().catch(undefined),
  reparticion: z.coerce.number().int().positive().max(999_999).optional().catch(undefined),
  convenio: z.string().refine(esGrupo).optional().catch(undefined),
});

export type Parametros = Record<string, string | string[] | undefined>;

export interface Filtro {
  corteId: number;
  fecha: string;
  secretaria: string | null;
  reparticion: number | null;
  grupo: Grupo | null;
}

export interface Corte {
  id: number;
  fecha: string;
  filas: number;
}

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function leerParametros(p: Parametros) {
  return esquema.parse({
    corte: primero(p.corte),
    secretaria: primero(p.secretaria),
    reparticion: primero(p.reparticion),
    convenio: primero(p.convenio),
  });
}

export async function listarCortes(q: Consulta): Promise<Corte[]> {
  return q<Corte>("select id, to_char(fecha, 'YYYY-MM-DD') as fecha, filas from cortes order by fecha desc");
}

/**
 * Filtro de la página: el corte pedido (o el último) y los filtros de la URL. Null si todavía no
 * se cargó ningún corte.
 */
export async function resolverFiltro(q: Consulta, p: Parametros): Promise<{ filtro: Filtro; cortes: Corte[] } | null> {
  const cortes = await listarCortes(q);
  if (!cortes.length) return null;
  const pedido = leerParametros(p);
  const corte = cortes.find((c) => c.fecha === pedido.corte) ?? cortes[0];
  return {
    cortes,
    filtro: {
      corteId: corte.id,
      fecha: corte.fecha,
      secretaria: pedido.secretaria ?? null,
      reparticion: pedido.reparticion ?? null,
      grupo: (pedido.convenio as Grupo | undefined) ?? null,
    },
  };
}

/** Condición sobre la vista `dotacion` con los parámetros $1 a $4 (corte, secretaría, repartición, grupo). */
export const DONDE = `corte_id = $1 and ($2::text is null or secretaria = $2) and ($3::int is null or reparticion_codigo = $3) and ($4::text is null or grupo = $4)`;
export const parametros = (f: Filtro, corteId = f.corteId) => [corteId, f.secretaria, f.reparticion, f.grupo];

export const hayFiltros = (f: Pick<Filtro, "secretaria" | "reparticion" | "grupo">) => Boolean(f.secretaria || f.reparticion || f.grupo);

/** Query string para links que conservan el filtro (sin el corte, salvo que se pida). */
export function aQuery(f: Partial<Filtro>, { conCorte = true } = {}) {
  const u = new URLSearchParams();
  if (conCorte && f.fecha) u.set("corte", f.fecha);
  if (f.secretaria) u.set("secretaria", f.secretaria);
  if (f.reparticion) u.set("reparticion", String(f.reparticion));
  if (f.grupo) u.set("convenio", f.grupo);
  const s = u.toString();
  return s ? `?${s}` : "";
}
