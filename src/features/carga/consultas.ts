import "server-only";
import type { Aviso } from "@/domain/corte";
import type { Consulta } from "@/lib/db";

export interface CorteCargado {
  id: number;
  fecha: string;
  archivo: string;
  filas: number;
  en_dotacion: number;
  avisos: Aviso[];
  cargado_at: Date;
}

export async function cortesCargados(q: Consulta): Promise<CorteCargado[]> {
  return q<CorteCargado>(
    `select c.id, to_char(c.fecha, 'YYYY-MM-DD') as fecha, c.archivo, c.filas, c.avisos, c.cargado_at,
            (select count(*)::int from dotacion d where d.corte_id = c.id) as en_dotacion
     from cortes c order by c.fecha desc`,
  );
}

export interface ConvenioCatalogo {
  codigo: number;
  nombre: string;
  grupo: string | null;
  /** Agentes con ese código en el último corte. */
  agentes: number;
}

/** El catálogo, más los códigos del último corte que no están en él (con nombre vacío). */
export async function convenios(q: Consulta): Promise<{ catalogo: ConvenioCatalogo[]; desconocidos: { codigo: number | null; agentes: number }[] }> {
  const catalogo = await q<ConvenioCatalogo>(
    `select v.codigo, v.nombre, v.grupo,
            (select count(*)::int from agentes_corte a where a.corte_id = (select id from cortes order by fecha desc limit 1) and a.convenio_codigo = v.codigo) as agentes
     from convenios v order by v.codigo`,
  );
  const desconocidos = await q<{ codigo: number | null; agentes: number }>(
    `select a.convenio_codigo as codigo, count(*)::int as agentes
     from agentes_corte a
     where a.corte_id = (select id from cortes order by fecha desc limit 1)
       and not exists (select 1 from convenios v where v.codigo = a.convenio_codigo)
     group by 1 order by 1`,
  );
  return { catalogo, desconocidos };
}

export interface ResumenHistorico {
  dimension: string;
  desde: string;
  hasta: string;
  fechas: number;
}

export async function resumenHistorico(q: Consulta): Promise<ResumenHistorico[]> {
  return q<ResumenHistorico>(
    `select dimension, to_char(min(fecha), 'YYYY-MM-DD') as desde, to_char(max(fecha), 'YYYY-MM-DD') as hasta, count(distinct fecha)::int as fechas
     from series_historicas group by 1 order by 1`,
  );
}
