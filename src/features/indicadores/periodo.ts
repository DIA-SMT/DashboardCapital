import "server-only";
import { mesAnio } from "@/lib/fechas";

/** El período de una página: un año calendario o los últimos 12 meses con datos. */
export interface Periodo {
  /** "" = últimos 12 meses; si no, el año. Es lo que va en ?anio=. */
  valor: string;
  desde: string;
  hasta: string;
  etiqueta: string;
}

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Primer día del mes, n meses antes (o después) de la fecha. */
export function sumarMeses(iso: string, n: number) {
  const d = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** Los meses (AAAA-MM-01) de un período, para dibujar también los meses en cero. */
export function mesesDe(p: Periodo): string[] {
  const meses: string[] = [];
  for (let m = sumarMeses(p.desde, 0); m <= p.hasta; m = sumarMeses(m, 1)) meses.push(m);
  return meses;
}

/**
 * Valida ?anio= contra los años que tienen datos. Sin año (o con uno que no existe), los 12 meses
 * que terminan en el último dato: así una planilla que se dejó de cargar no queda en blanco.
 */
export function resolverPeriodo(param: string | string[] | undefined, anios: number[], ultimo: string): Periodo {
  const pedido = Number(primero(param));
  // El año en curso llega hasta el último dato: los meses que faltan no se dibujan como ceros.
  if (anios.includes(pedido)) {
    const fin = `${pedido}-12-31`;
    return { valor: String(pedido), desde: `${pedido}-01-01`, hasta: ultimo < fin ? ultimo : fin, etiqueta: String(pedido) };
  }
  return { valor: "", desde: sumarMeses(ultimo, -11), hasta: ultimo, etiqueta: `los 12 meses hasta ${mesAnio(ultimo)}` };
}

export const opcionesDePeriodo = (anios: number[], ultimo: string) => [
  { valor: "", texto: `Últimos 12 meses (hasta ${mesAnio(ultimo)})` },
  ...[...anios].sort((a, b) => b - a).map((a) => ({ valor: String(a), texto: `Año ${a}` })),
];

/** Los puntos de una serie mensual, con cero en los meses sin datos. */
export function serieMensual(p: Periodo, puntos: { mes: string; serie: string; valor: number }[], serie: string) {
  const valores = new Map(puntos.filter((x) => x.serie === serie).map((x) => [x.mes, x.valor]));
  return mesesDe(p).map((mes) => ({ fecha: mes, cantidad: valores.get(mes) ?? 0 }));
}
