// Reglas del tablero: grupos de convenio, rangos y combinación de series. Puro.

/** Grupos de convenio que forman la dotación, en el orden fijo de los gráficos (color por grupo). */
export const GRUPOS = ["PLANTA PERMANENTE", "CONTRATADO", "DOCENTE", "FUNCIONARIO", "GABINETE", "TEMPORARIO"] as const;
export type Grupo = (typeof GRUPOS)[number];

export const esGrupo = (v: string): v is Grupo => (GRUPOS as readonly string[]).includes(v);

/** Rangos de edad de 10 años, como los informes de personal. */
export const RANGOS_EDAD = ["Hasta 29", "30 a 39", "40 a 49", "50 a 59", "60 a 64", "65 o más"] as const;

/** Expresión SQL que devuelve el rango de edad (mismo texto que RANGOS_EDAD). */
export const SQL_RANGO_EDAD = `case
  when edad is null then null
  when edad < 30 then 'Hasta 29'
  when edad < 40 then '30 a 39'
  when edad < 50 then '40 a 49'
  when edad < 60 then '50 a 59'
  when edad < 65 then '60 a 64'
  else '65 o más' end`;

export const RANGOS_ANTIGUEDAD = ["Menos de 5", "5 a 9", "10 a 19", "20 a 29", "30 o más"] as const;
// Años desde el ingreso al municipio hasta la fecha del corte. La columna «Antig_a» de Civitas no
// sirve para esto: es la antigüedad reconocida por servicios anteriores y vale 0 en casi todos.
const ANIOS_DESDE_INGRESO = `extract(year from age((select c.fecha from cortes c where c.id = corte_id), fecha_ingreso))`;
export const SQL_RANGO_ANTIGUEDAD = `case
  when fecha_ingreso is null then null
  when ${ANIOS_DESDE_INGRESO} < 5 then 'Menos de 5'
  when ${ANIOS_DESDE_INGRESO} < 10 then '5 a 9'
  when ${ANIOS_DESDE_INGRESO} < 20 then '10 a 19'
  when ${ANIOS_DESDE_INGRESO} < 30 then '20 a 29'
  else '30 o más' end`;

export interface Punto {
  fecha: string;
  categoria: string;
  cantidad: number;
}

/**
 * Une los puntos calculados de los cortes con los de la serie histórica: para una fecha que tiene
 * corte manda el corte. Devuelve los puntos ordenados por fecha.
 */
export function combinarSeries(deCortes: Punto[], historicos: Punto[]): Punto[] {
  const fechasConCorte = new Set(deCortes.map((p) => p.fecha));
  return [...historicos.filter((p) => !fechasConCorte.has(p.fecha)), ...deCortes].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Totales por fecha a partir de puntos por categoría. */
export function totalesPorFecha(puntos: Punto[], categoria = "Total"): Punto[] {
  const m = new Map<string, number>();
  for (const p of puntos) m.set(p.fecha, (m.get(p.fecha) ?? 0) + p.cantidad);
  return [...m].map(([fecha, cantidad]) => ({ fecha, categoria, cantidad })).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
