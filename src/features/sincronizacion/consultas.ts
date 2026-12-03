import "server-only";
import type { Aviso } from "@/domain/corte";
import { FUENTES, type FuenteId } from "@/domain/fuentes";
import type { Consulta } from "@/lib/db";

export interface EstadoFuente {
  id: FuenteId;
  nombre: string;
  planilla: string;
  descripcion: string;
  planillas: string[];
  activa: boolean;
  sincronizada_at: Date | null;
  estado: "ok" | "sin-cambios" | "error" | null;
  mensaje: string | null;
  filas: number | null;
  avisos: Aviso[];
}

/** Las fuentes en el orden de FUENTES, con su configuración y el resultado de la última sincronización. */
export async function estadoFuentes(q: Consulta): Promise<EstadoFuente[]> {
  const filas = await q<Omit<EstadoFuente, "nombre" | "planilla" | "descripcion">>(
    "select id, planillas, activa, sincronizada_at, estado, mensaje, filas, avisos from fuentes",
  );
  const porId = new Map(filas.map((f) => [f.id, f]));
  return FUENTES.map((f) => ({
    planillas: [],
    activa: true,
    sincronizada_at: null,
    estado: null,
    mensaje: null,
    filas: null,
    avisos: [],
    ...porId.get(f.id),
    id: f.id,
    nombre: f.nombre,
    planilla: f.planilla,
    descripcion: f.descripcion,
  }));
}

export interface Sincronizacion {
  fuente: FuenteId;
  origen: "automatica" | "manual";
  inicio: Date;
  estado: "ok" | "sin-cambios" | "error" | null;
  filas: number | null;
  mensaje: string | null;
}

export async function ultimasSincronizaciones(q: Consulta, limite = 12): Promise<Sincronizacion[]> {
  return q<Sincronizacion>("select fuente, origen, inicio, estado, filas, mensaje from sincronizaciones order by inicio desc, id desc limit $1", [limite]);
}

/** Cuándo se actualizó por última vez una fuente, para mostrarlo en su página. */
export async function actualizacionDe(q: Consulta, fuente: FuenteId): Promise<{ configurada: boolean; sincronizada_at: Date | null; estado: string | null }> {
  const [f] = await q<{ configurada: boolean; sincronizada_at: Date | null; estado: string | null }>(
    "select cardinality(planillas) > 0 as configurada, sincronizada_at, estado from fuentes where id = $1",
    [fuente],
  );
  return f ?? { configurada: false, sincronizada_at: null, estado: null };
}
