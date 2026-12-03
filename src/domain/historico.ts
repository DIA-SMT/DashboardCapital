// Series de totales de la planilla vieja (CANTIDAD AGENTES, POR SECRETARIA): una fila por
// categoría y una columna por fecha. Se pasan a formato largo para guardarlas.
import { dia, entero, normalizarClave, texto, type Celda } from "./celdas.ts";

export type Dimension = "convenio" | "secretaria";

export interface PuntoHistorico {
  fecha: string;
  dimension: Dimension;
  categoria: string;
  cantidad: number;
}

/** Qué hoja de la planilla vieja es cada serie, por su nombre. */
export function dimensionDeHoja(nombre: string): Dimension | null {
  const n = normalizarClave(nombre);
  if (n === "CANTIDAD AGENTES") return "convenio";
  if (n === "POR SECRETARIA") return "secretaria";
  return null;
}

/**
 * Lee una tabla ancha: primera fila con encabezado de categoría y fechas («8/29/2025», escritas
 * mes/día como en la planilla), y debajo una fila por categoría hasta TOTAL o una fila vacía.
 */
export function interpretarSerieAncha(filas: Celda[][], dimension: Dimension): PuntoHistorico[] {
  const iEnc = filas.slice(0, 5).findIndex((f) => f.slice(1).some((c) => dia(c, { mesPrimero: true }) !== null));
  if (iEnc < 0) return [];
  const fechas = filas[iEnc].map((c, i) => (i === 0 ? null : dia(c, { mesPrimero: true })));
  const puntos = new Map<string, PuntoHistorico>();
  for (const fila of filas.slice(iEnc + 1)) {
    const categoria = texto(fila[0] ?? null);
    if (!categoria || categoria === "TOTAL") break;
    fechas.forEach((fecha, i) => {
      const cantidad = fecha ? entero(fila[i] ?? null) : null;
      if (fecha && cantidad !== null && cantidad >= 0) {
        // Si una fecha se repite en el encabezado, gana la última columna.
        puntos.set(`${fecha}|${categoria}`, { fecha, dimension, categoria, cantidad });
      }
    });
  }
  return [...puntos.values()];
}
