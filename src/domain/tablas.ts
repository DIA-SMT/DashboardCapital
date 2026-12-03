// Lectura de tablas de planillas por nombre de columna. Puro: lo usan la sincronización, los
// scripts y los tests. Las columnas se reconocen por su encabezado normalizado, no por posición,
// porque las planillas de Capital Humano cambian de orden y agregan columnas.
import { normalizarClave, texto, type Celda } from "./celdas.ts";

export interface Columna<K extends string> {
  campo: K;
  /** Encabezados aceptados, ya normalizados. Uno que termina en «*» acepta cualquier encabezado que empiece así. */
  encabezados: string[];
  requerida?: boolean;
}

export type Registro<K extends string> = Record<K, Celda> & { extras: Record<string, Celda> };

const coincide = (encabezado: string, alias: string) => (alias.endsWith("*") ? encabezado.startsWith(alias.slice(0, -1)) : encabezado === alias);

/**
 * Busca la fila de encabezados en las primeras 15 filas (la primera que tiene todas las columnas
 * requeridas) y devuelve un registro por fila con datos. Las columnas que no están en `columnas`
 * quedan en `extras`, con el encabezado normalizado como clave.
 */
export function leerTabla<K extends string>(filas: Celda[][], columnas: Columna<K>[]): { registros: Registro<K>[]; faltantes: K[] } | null {
  const requeridas = columnas.filter((c) => c.requerida);
  const iEnc = filas.slice(0, 15).findIndex((f) => {
    const enc = f.map(normalizarClave);
    return requeridas.every((c) => enc.some((e) => c.encabezados.some((a) => coincide(e, a))));
  });
  if (iEnc < 0) return null;
  const enc = filas[iEnc].map(normalizarClave);
  const posicion = new Map<K, number>();
  for (const c of columnas) {
    // Si un encabezado se repite, gana la primera columna que coincide con el alias más específico.
    for (const alias of c.encabezados) {
      const i = enc.findIndex((e, j) => coincide(e, alias) && ![...posicion.values()].includes(j));
      if (i >= 0) {
        posicion.set(c.campo, i);
        break;
      }
    }
  }
  const usadas = new Set(posicion.values());
  const registros: Registro<K>[] = [];
  for (const fila of filas.slice(iEnc + 1)) {
    if (!fila.some((c) => c !== null && c !== undefined && String(c).trim() !== "")) continue;
    const r = { extras: {} } as Registro<K>;
    for (const c of columnas) (r as Record<string, Celda>)[c.campo] = posicion.has(c.campo) ? (fila[posicion.get(c.campo)!] ?? null) : null;
    enc.forEach((e, j) => {
      if (e && !usadas.has(j)) r.extras[e] = fila[j] ?? null;
    });
    registros.push(r);
  }
  return { registros, faltantes: columnas.filter((c) => !posicion.has(c.campo)).map((c) => c.campo) };
}

/** Sí / no escrito de cualquiera de las formas de las planillas; null si está vacío o no se entiende. */
export function siNo(valor: Celda): boolean | null {
  if (typeof valor === "boolean") return valor;
  if (typeof valor === "number") return valor !== 0;
  const t = normalizarClave(valor);
  if (!t) return null;
  if (["SI", "S", "X", "TRUE", "VERDADERO", "OK", "1", "APLICA", "PASA"].includes(t) || t.startsWith("SI ")) return true;
  if (["NO", "N", "FALSE", "FALSO", "0", "NO APLICA", "NO PASA"].includes(t) || t.startsWith("NO ")) return false;
  return null;
}

/** Número con decimales («7,5», «7.5», 7.5), o null. */
export function decimalDe(valor: Celda): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor !== "string") return null;
  const t = valor.trim().replace(/\s/g, "");
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(",", "."));
}

/** Texto de una celda que puede ser número (códigos como «D1-D3» o 242). */
export function textoDe(valor: Celda): string | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor) : null;
  return texto(valor);
}

const MESES: Record<string, number> = {
  ENE: 1, ENERO: 1, FEB: 2, FEBRERO: 2, MAR: 3, MARZO: 3, ABR: 4, ABRIL: 4, MAY: 5, MAYO: 5, JUN: 6, JUNIO: 6, JUL: 7, JULIO: 7,
  AGO: 8, AGOSTO: 8, SEP: 9, SEPT: 9, SET: 9, SEPTIEMBRE: 9, SETIEMBRE: 9, OCT: 10, OCTUBRE: 10, NOV: 11, NOVIEMBRE: 11, DIC: 12, DICIEMBRE: 12,
};

/**
 * Primer día del mes de un período escrito como en las planillas: «12/2024», «DIC-24»,
 * «diciembre 2024», «JUNIO 2025». Devuelve AAAA-MM-01, o null.
 */
export function mesDePeriodo(valor: Celda): string | null {
  if (valor instanceof Date) return valor.toISOString().slice(0, 8) + "01";
  const t = normalizarClave(valor);
  let m = /^(\d{1,2}) (\d{4}|\d{2})$/.exec(t);
  let mes: number | undefined;
  let anio: number | undefined;
  if (m) [mes, anio] = [+m[1], +m[2]];
  m ??= /^([A-Z]+) (?:DE )?(\d{4}|\d{2})$/.exec(t);
  if (m && mes === undefined) [mes, anio] = [MESES[m[1]], +m[2]];
  if (!mes || !anio || mes < 1 || mes > 12) return null;
  if (anio < 100) anio += 2000;
  return `${anio}-${String(mes).padStart(2, "0")}-01`;
}
