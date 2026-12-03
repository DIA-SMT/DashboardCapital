import "server-only";
import { combinarSeries, GRUPOS, SQL_RANGO_ANTIGUEDAD, SQL_RANGO_EDAD, totalesPorFecha, type Punto } from "@/domain/dotacion";
import type { Consulta } from "@/lib/db";
import { DONDE, hayFiltros, parametros, type Filtro } from "./filtros";

export interface Conteo {
  etiqueta: string;
  cantidad: number;
}

/**
 * Dimensiones por las que se puede contar. Las expresiones son fijas (nunca vienen de la URL).
 * `null` y los textos vacíos se agrupan como «Sin dato».
 */
const DIMENSIONES = {
  grupo: "grupo",
  secretaria: "secretaria",
  reparticion: "reparticion",
  categoria: "categoria::text",
  funcion: "funcion",
  nivel_titulo: "nivel_titulo",
  titulo: "titulo",
  localidad: "localidad",
  sexo: "sexo",
  rango_edad: SQL_RANGO_EDAD,
  rango_antiguedad: SQL_RANGO_ANTIGUEDAD,
} as const;
export type Dimension = keyof typeof DIMENSIONES;

export const SIN_DATO = "Sin dato";

/** Cantidad de agentes de la dotación por dimensión, de mayor a menor. */
export async function contarPor(q: Consulta, f: Filtro, dimension: Dimension): Promise<Conteo[]> {
  return q<Conteo>(
    `select coalesce(nullif((${DIMENSIONES[dimension]}), ''), '${SIN_DATO}') as etiqueta, count(*)::int as cantidad
     from dotacion where ${DONDE}
     group by 1 order by 2 desc, 1`,
    parametros(f),
  );
}

export interface Resumen {
  total: number;
  edad_promedio: number | null;
  mujeres: number;
  varones: number;
  con_funcion: number;
  /** Agentes del corte que no se cuentan (proceso de baja, adscriptos, convenios sin catálogo). */
  fuera_de_dotacion: number;
}

export async function resumen(q: Consulta, f: Filtro): Promise<Resumen> {
  const [r] = await q<Resumen>(
    `select count(*)::int as total,
            round(avg(edad)::numeric, 1)::float as edad_promedio,
            count(*) filter (where sexo = 'FEMENINO')::int as mujeres,
            count(*) filter (where sexo = 'MASCULINO')::int as varones,
            count(*) filter (where funcion is not null and funcion <> 'NO DECLARADA')::int as con_funcion,
            (select count(*)::int from agentes_corte a where a.corte_id = $1
               and not exists (select 1 from convenios c where c.codigo = a.convenio_codigo and c.grupo is not null)) as fuera_de_dotacion
     from dotacion where ${DONDE}`,
    parametros(f),
  );
  return r;
}

/** El corte anterior al del filtro, si hay. */
export async function corteAnterior(q: Consulta, f: Filtro): Promise<{ id: number; fecha: string } | null> {
  const [c] = await q<{ id: number; fecha: string }>(
    "select id, to_char(fecha, 'YYYY-MM-DD') as fecha from cortes where fecha < $1::date order by fecha desc limit 1",
    [f.fecha],
  );
  return c ?? null;
}

export interface Comparacion {
  fecha: string;
  total_anterior: number;
  /** Legajos que están ahora en la dotación (con el filtro) y no estaban en la dotación del corte anterior. */
  altas: number;
  /** Legajos que estaban en la dotación (con el filtro) y ya no están en la dotación. */
  bajas: number;
}

/** Diferencias con el corte anterior. Los cambios de secretaría o repartición no son altas ni bajas. */
export async function compararConAnterior(q: Consulta, f: Filtro): Promise<Comparacion | null> {
  const anterior = await corteAnterior(q, f);
  if (!anterior) return null;
  const [r] = await q<Omit<Comparacion, "fecha">>(
    `select
       (select count(*)::int from dotacion where ${DONDE.replace("corte_id = $1", "corte_id = $5")}) as total_anterior,
       (select count(*)::int from dotacion d where ${DONDE}
          and not exists (select 1 from dotacion x where x.corte_id = $5 and x.legajo = d.legajo)) as altas,
       (select count(*)::int from dotacion d where ${DONDE.replace("corte_id = $1", "d.corte_id = $5")}
          and not exists (select 1 from dotacion x where x.corte_id = $1 and x.legajo = d.legajo)) as bajas`,
    [...parametros(f), anterior.id],
  );
  return { fecha: anterior.fecha, ...r };
}

export interface FilaPiramide {
  rango: string;
  mujeres: number;
  varones: number;
}

export async function piramide(q: Consulta, f: Filtro): Promise<FilaPiramide[]> {
  return q<FilaPiramide>(
    `select ${SQL_RANGO_EDAD} as rango,
            count(*) filter (where sexo = 'FEMENINO')::int as mujeres,
            count(*) filter (where sexo = 'MASCULINO')::int as varones
     from dotacion where ${DONDE} and edad is not null
     group by 1`,
    parametros(f),
  );
}

export interface Cruce {
  secretaria: string;
  grupo: string;
  cantidad: number;
}

/** Secretaría × grupo de convenio, para la tabla de Estructura. */
export async function secretariaPorGrupo(q: Consulta, f: Filtro): Promise<Cruce[]> {
  return q<Cruce>(
    `select coalesce(secretaria, '${SIN_DATO}') as secretaria, grupo, count(*)::int as cantidad
     from dotacion where ${DONDE} group by 1, 2`,
    parametros(f),
  );
}

export interface Opciones {
  secretarias: string[];
  reparticiones: { codigo: number; nombre: string; secretaria: string | null }[];
}

/** Valores para los filtros, del corte elegido. */
export async function opcionesDeFiltro(q: Consulta, corteId: number): Promise<Opciones> {
  const secretarias = await q<{ secretaria: string }>(
    "select distinct secretaria from dotacion where corte_id = $1 and secretaria is not null order by 1",
    [corteId],
  );
  const reparticiones = await q<{ codigo: number; nombre: string; secretaria: string | null }>(
    `select reparticion_codigo as codigo, min(coalesce(reparticion, 'Repartición ' || reparticion_codigo)) as nombre, min(secretaria) as secretaria
     from dotacion where corte_id = $1 and reparticion_codigo is not null group by 1 order by 2`,
    [corteId],
  );
  return { secretarias: secretarias.map((s) => s.secretaria), reparticiones };
}

export type SerieEvolucion = "grupo" | "secretaria";

/**
 * Evolución de la dotación por grupo de convenio o por secretaría. Con filtros solo hay datos de los
 * cortes; sin filtros se suman los totales históricos de la planilla para las fechas sin corte.
 */
export async function evolucion(q: Consulta, f: Pick<Filtro, "secretaria" | "reparticion" | "grupo">, serie: SerieEvolucion): Promise<{ puntos: Punto[]; total: Punto[]; conHistorico: boolean }> {
  const columna = serie === "grupo" ? "grupo" : `coalesce(secretaria, '${SIN_DATO}')`;
  const deCortes = await q<Punto>(
    `select to_char(c.fecha, 'YYYY-MM-DD') as fecha, ${columna} as categoria, count(*)::int as cantidad
     from dotacion d join cortes c on c.id = d.corte_id
     where ($1::text is null or secretaria = $1) and ($2::int is null or reparticion_codigo = $2) and ($3::text is null or grupo = $3)
     group by 1, 2`,
    [f.secretaria, f.reparticion, f.grupo],
  );
  const conHistorico = !hayFiltros(f);
  const historicos = conHistorico
    ? await q<Punto>(
        `select to_char(fecha, 'YYYY-MM-DD') as fecha, categoria, cantidad from series_historicas
         where dimension = $1 and ($1 <> 'convenio' or categoria = any($2::text[]))`,
        [serie === "grupo" ? "convenio" : "secretaria", [...GRUPOS]],
      )
    : [];
  const puntos = combinarSeries(deCortes, historicos);
  return { puntos, total: totalesPorFecha(puntos), conHistorico };
}

export interface MovimientoPorCorte {
  fecha: string;
  altas: number;
  bajas: number;
}

/** Altas y bajas de cada corte respecto del anterior (con el filtro). */
export async function movimientosPorCorte(q: Consulta, f: Pick<Filtro, "secretaria" | "reparticion" | "grupo">): Promise<MovimientoPorCorte[]> {
  return q<MovimientoPorCorte>(
    `with c as (select id, fecha, lag(id) over (order by fecha) as anterior from cortes)
     select to_char(c.fecha, 'YYYY-MM-DD') as fecha,
       (select count(*)::int from dotacion d where d.corte_id = c.id
          and ($1::text is null or d.secretaria = $1) and ($2::int is null or d.reparticion_codigo = $2) and ($3::text is null or d.grupo = $3)
          and not exists (select 1 from dotacion x where x.corte_id = c.anterior and x.legajo = d.legajo)) as altas,
       (select count(*)::int from dotacion d where d.corte_id = c.anterior
          and ($1::text is null or d.secretaria = $1) and ($2::int is null or d.reparticion_codigo = $2) and ($3::text is null or d.grupo = $3)
          and not exists (select 1 from dotacion x where x.corte_id = c.id and x.legajo = d.legajo)) as bajas
     from c where c.anterior is not null order by c.fecha`,
    [f.secretaria, f.reparticion, f.grupo],
  );
}
