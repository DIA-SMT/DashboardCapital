// Valores de celda de un Excel y su interpretación. Puro: lo usan la app, los scripts y los tests.

export type Celda = string | number | boolean | Date | null;

/** Mayúsculas, sin tildes, sin signos y con un solo espacio: para comparar encabezados. */
export function normalizarClave(valor: Celda): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

const VACIOS = new Set(["", "NULL", "#N/A", "N/A", "#REF!", "#VALUE!", "-"]);

/** Texto en mayúsculas con espacios prolijos, o null si la celda está vacía o es un error. */
export function texto(valor: Celda): string | null {
  if (valor === null || valor === undefined || valor instanceof Date) return null;
  const t = String(valor).replace(/\s+/g, " ").trim().toUpperCase();
  return VACIOS.has(t) ? null : t;
}

/** Entero, o null. Acepta «22», 22, «22.0» y «0022». */
export function entero(valor: Celda): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? Math.trunc(valor) : null;
  if (typeof valor !== "string") return null;
  const t = valor.trim().replace(/\.0+$/, "");
  return /^-?\d{1,9}$/.test(t) ? Number(t) : null;
}

const iso = (a: number, m: number, d: number) => {
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return f.toISOString().slice(0, 10);
};

/**
 * Día calendario como AAAA-MM-DD, o null.
 *   * Date: las celdas de fecha de un .xlsx llegan como medianoche UTC.
 *   * Número: serial de Excel (días desde 1899-12-30).
 *   * Texto: AAAA-MM-DD, o D/M/AAAA (el formato de Argentina). Con `mesPrimero`, M/D/AAAA, que es
 *     como están escritas las fechas de los encabezados de CANTIDAD AGENTES («8/29/2025»).
 *     Si una de las dos partes pasa de 12, se usa la única lectura posible.
 */
export function dia(valor: Celda, { mesPrimero = false } = {}): string | null {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString().slice(0, 10);
  if (typeof valor === "number") {
    if (valor < 1 || valor > 80_000) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.round(valor) * 86_400_000).toISOString().slice(0, 10);
  }
  if (typeof valor !== "string") return null;
  const t = valor.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (!m) return null;
  let [a, b] = [+m[1], +m[2]];
  const anio = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  if (mesPrimero ? a <= 12 || b > 12 : a <= 12 && b > 12) [a, b] = [b, a];
  return iso(anio, b, a);
}

/** Años cumplidos a una fecha (ambas AAAA-MM-DD). */
export function edadA(nacimiento: string, fecha: string): number {
  const [an, mn, dn] = nacimiento.split("-").map(Number);
  const [af, mf, df] = fecha.split("-").map(Number);
  return af - an - (mf < mn || (mf === mn && df < dn) ? 1 : 0);
}
