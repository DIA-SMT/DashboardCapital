import "server-only";
import type { Dato } from "@/components/graficos";
import type { FuenteId } from "@/domain/fuentes";
import type { Consulta } from "@/lib/db";
import { SIN_DATO } from "@/lib/formato";
import type { EstadoLectura } from "./components/fuente";
import type { Periodo } from "./periodo";

// Consultas de las secciones que salen de las fuentes sincronizadas (D-007). Los nombres de
// tablas y columnas que se interpolan son constantes de este archivo, nunca datos de la URL.

export async function lecturas(q: Consulta, ids: FuenteId[]): Promise<EstadoLectura[]> {
  const filas = await q<EstadoLectura>(
    `select id, cardinality(planillas) > 0 as configurada, sincronizada_at, estado,
            exists (select 1 from unnest(planillas) p where p like 'ejemplo:%') as ejemplo
     from fuentes where id = any($1::text[])`,
    [ids],
  );
  return ids.map((id) => filas.find((f) => f.id === id) ?? { id, configurada: false, sincronizada_at: null, estado: null, ejemplo: false });
}

/** Años con datos y el último día con datos de una o más columnas de fecha. */
async function rango(q: Consulta, fuentes: string[]): Promise<{ anios: number[]; ultimo: string } | null> {
  const union = fuentes.join(" union all ");
  const [r] = await q<{ anios: number[] | null; ultimo: string | null }>(
    `select array_agg(distinct extract(year from f)::int order by extract(year from f)::int) as anios, to_char(max(f), 'YYYY-MM-DD') as ultimo
     from (${union}) t(f) where f is not null`,
  );
  return r?.ultimo ? { anios: r.anios ?? [], ultimo: r.ultimo } : null;
}

const agrupar = (q: Consulta, desde: string, expr: string, params: unknown[]) =>
  q<Dato>(
    `select coalesce(nullif(trim((${expr})::text), ''), '${SIN_DATO}') as etiqueta, count(*)::int as cantidad
     from ${desde} group by 1 order by 2 desc, 1`,
    params,
  );

export interface PuntoMes {
  mes: string;
  serie: string;
  valor: number;
}

// --- movimientos -------------------------------------------------------------------------

export const rangoMovimientos = (q: Consulta) => rango(q, ["select fecha from movimientos", "select fecha_inicio from reubicaciones"]);

export async function movimientos(q: Consulta, p: Periodo) {
  const params = [p.desde, p.hasta];
  const enPeriodo = "movimientos where fecha between $1 and $2";
  const [totales] = await q<{ altas: number; bajas: number; reubicaciones: number }>(
    `select count(*) filter (where tipo = 'alta')::int as altas, count(*) filter (where tipo = 'baja')::int as bajas,
            (select count(*)::int from reubicaciones where fecha_inicio between $1 and $2) as reubicaciones
     from ${enPeriodo}`,
    params,
  );
  const [porMes, motivos, bajasSecretaria, altasSecretaria, altasConvenio, bajasConvenio, antiguedad, edadBaja] = await Promise.all([
    q<PuntoMes>(`select to_char(date_trunc('month', fecha), 'YYYY-MM-DD') as mes, tipo as serie, count(*)::int as valor from ${enPeriodo} group by 1, 2`, params),
    agrupar(q, `${enPeriodo} and tipo = 'baja'`, "motivo", params),
    agrupar(q, `${enPeriodo} and tipo = 'baja'`, "secretaria", params),
    agrupar(q, `${enPeriodo} and tipo = 'alta'`, "secretaria", params),
    agrupar(q, `${enPeriodo} and tipo = 'alta'`, "convenio", params),
    agrupar(q, `${enPeriodo} and tipo = 'baja'`, "convenio", params),
    agrupar(
      q,
      `${enPeriodo} and tipo = 'baja'`,
      `case when anios_trabajados is null then null when anios_trabajados < 5 then 'Menos de 5' when anios_trabajados < 10 then '5 a 9'
            when anios_trabajados < 20 then '10 a 19' when anios_trabajados < 30 then '20 a 29' else '30 o más' end`,
      params,
    ),
    agrupar(
      q,
      `${enPeriodo} and tipo = 'baja'`,
      `case when edad is null then null when edad < 30 then 'Hasta 29' when edad < 40 then '30 a 39' when edad < 50 then '40 a 49'
            when edad < 60 then '50 a 59' when edad < 65 then '60 a 64' else '65 o más' end`,
      params,
    ),
  ]);
  return { totales, porMes, motivos, bajasSecretaria, altasSecretaria, altasConvenio, bajasConvenio, antiguedad, edadBaja };
}

export async function reubicaciones(q: Consulta, p: Periodo) {
  const params = [p.desde, p.hasta];
  const enPeriodo = "reubicaciones where fecha_inicio between $1 and $2";
  const [estados, motivos, solicita, flujos] = await Promise.all([
    agrupar(q, enPeriodo, "estado", params),
    agrupar(q, enPeriodo, "motivo", params),
    agrupar(q, enPeriodo, "solicita", params),
    q<{ origen: string; destino: string; cantidad: number }>(
      `select coalesce(secretaria_origen, '${SIN_DATO}') as origen, coalesce(secretaria_destino, '${SIN_DATO}') as destino, count(*)::int as cantidad
       from ${enPeriodo} group by 1, 2 order by 3 desc, 1, 2 limit 12`,
      params,
    ),
  ]);
  return { estados, motivos, solicita, flujos };
}

// --- asistencia --------------------------------------------------------------------------

export const rangoAsistencia = (q: Consulta) => rango(q, ["select fecha from controles", "select desde from licencias"]);

export async function controles(q: Consulta, p: Periodo) {
  const params = [p.desde, p.hasta];
  const enPeriodo = "controles where fecha between $1 and $2";
  const [totales] = await q<{ controles: number; auditados: number; ausentes: number; fin_de_semana: number }>(
    `select count(*)::int as controles, coalesce(sum(auditados), 0)::int as auditados, coalesce(sum(ausentes), 0)::int as ausentes,
            count(*) filter (where fin_de_semana)::int as fin_de_semana
     from ${enPeriodo}`,
    params,
  );
  const [porMes, porSecretaria, novedades, turnos, tipos] = await Promise.all([
    q<{ mes: string; auditados: number; ausentes: number }>(
      `select to_char(date_trunc('month', fecha), 'YYYY-MM-DD') as mes, sum(auditados)::int as auditados, coalesce(sum(ausentes), 0)::int as ausentes
       from ${enPeriodo} group by 1 order by 1`,
      params,
    ),
    q<{ secretaria: string; controles: number; auditados: number; ausentes: number }>(
      `select coalesce(secretaria, '${SIN_DATO}') as secretaria, count(*)::int as controles, sum(auditados)::int as auditados, coalesce(sum(ausentes), 0)::int as ausentes
       from ${enPeriodo} group by 1 order by (coalesce(sum(ausentes), 0)::float8 / nullif(sum(auditados), 0)) desc nulls last, 1`,
      params,
    ),
    q<Dato>(
      `select n.key as etiqueta, sum(n.value::int)::int as cantidad
       from controles c, jsonb_each_text(c.novedades) n
       where c.fecha between $1 and $2 group by 1 order by 2 desc, 1`,
      params,
    ),
    agrupar(q, enPeriodo, "turno", params),
    agrupar(q, enPeriodo, "tipo", params),
  ]);
  return { totales, porMes, porSecretaria, novedades, turnos, tipos };
}

export async function licencias(q: Consulta, p: Periodo) {
  const params = [p.desde, p.hasta];
  const enPeriodo = "licencias where desde between $1 and $2";
  const DIAS = "coalesce(hasta - desde + 1, dias)";
  const [totales] = await q<{ licencias: number; dias: number; promedio: number | null }>(
    `select count(*)::int as licencias, coalesce(sum(${DIAS}), 0)::int as dias, avg(${DIAS})::float8 as promedio from ${enPeriodo}`,
    params,
  );
  const [porMes, tipos, reparticiones, duracion] = await Promise.all([
    q<PuntoMes>(`select to_char(date_trunc('month', desde), 'YYYY-MM-DD') as mes, 'licencias' as serie, count(*)::int as valor from ${enPeriodo} group by 1`, params),
    agrupar(q, enPeriodo, "tipo", params),
    agrupar(q, enPeriodo, "reparticion", params),
    agrupar(
      q,
      enPeriodo,
      `case when ${DIAS} is null then null when ${DIAS} <= 1 then '1 día' when ${DIAS} <= 3 then '2 a 3' when ${DIAS} <= 7 then '4 a 7'
            when ${DIAS} <= 30 then '8 a 30' else 'Más de 30' end`,
      params,
    ),
  ]);
  return { totales, porMes, tipos, reparticiones, duracion };
}

// --- evaluaciones ------------------------------------------------------------------------

export interface PeriodoEvaluacion {
  periodo: string;
  mes: string | null;
  evaluados: number;
  total: number;
  promedio: number | null;
  recontratados: number;
  no_recontratados: number;
}

/** Cada período con sus números, del más viejo al más nuevo. */
export async function periodosEvaluacion(q: Consulta): Promise<PeriodoEvaluacion[]> {
  return q<PeriodoEvaluacion>(
    `select periodo, to_char(min(mes), 'YYYY-MM-DD') as mes, count(*)::int as total,
            count(*) filter (where coalesce(evaluado, puntaje is not null))::int as evaluados,
            avg(puntaje)::float8 as promedio,
            count(*) filter (where recontratado)::int as recontratados,
            count(*) filter (where recontratado = false)::int as no_recontratados
     from evaluaciones group by periodo order by min(mes) nulls first, periodo`,
  );
}

export async function evaluaciones(q: Consulta, periodo: string) {
  const params = [periodo];
  const enPeriodo = "evaluaciones where periodo = $1";
  const [notas, competencias, porSecretaria, [faltas]] = await Promise.all([
    agrupar(q, `${enPeriodo} and nota is not null`, "nota", params),
    q<{ competencia: string; promedio: number; evaluados: number }>(
      `select c.key as competencia, avg(c.value::numeric)::float8 as promedio, count(*)::int as evaluados
       from evaluaciones e, jsonb_each_text(e.competencias) c where e.periodo = $1 group by 1 order by 2 desc, 1`,
      params,
    ),
    q<{ secretaria: string; evaluados: number; promedio: number | null; recontratados: number }>(
      `select coalesce(secretaria, '${SIN_DATO}') as secretaria, count(*) filter (where puntaje is not null)::int as evaluados,
              avg(puntaje)::float8 as promedio, count(*) filter (where recontratado)::int as recontratados
       from ${enPeriodo} group by 1 order by 2 desc, 1`,
      params,
    ),
    q<{ con_aviso: number | null; sin_aviso: number | null; tarde: number | null; con_datos: number }>(
      `select sum(faltas_con_aviso)::int as con_aviso, sum(faltas_sin_aviso)::int as sin_aviso, sum(llegadas_tarde)::int as tarde,
              count(*) filter (where faltas_con_aviso is not null or faltas_sin_aviso is not null or llegadas_tarde is not null)::int as con_datos
       from ${enPeriodo}`,
      params,
    ),
  ]);
  return { notas, competencias, porSecretaria, faltas };
}

// --- conteos (selección y censo) ---------------------------------------------------------

export async function grupos(q: Consulta, fuente: "seleccion" | "censo"): Promise<string[]> {
  return (await q<{ grupo: string }>("select distinct grupo from conteos where fuente = $1 order by 1", [fuente])).map((r) => r.grupo);
}

/** Los conteos de un grupo, por dimensión, de mayor a menor. */
export async function conteos(q: Consulta, fuente: "seleccion" | "censo", grupo: string): Promise<Map<string, Dato[]>> {
  const filas = await q<{ dimension: string; etiqueta: string; cantidad: number }>(
    "select dimension, categoria as etiqueta, cantidad from conteos where fuente = $1 and grupo = $2 order by cantidad desc, categoria",
    [fuente, grupo],
  );
  const mapa = new Map<string, Dato[]>();
  for (const f of filas) mapa.set(f.dimension, [...(mapa.get(f.dimension) ?? []), { etiqueta: f.etiqueta, cantidad: f.cantidad }]);
  return mapa;
}
