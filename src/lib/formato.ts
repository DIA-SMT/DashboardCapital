export const SIN_DATO = "—";

const ENTERO = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 4.532 */
export const numero = (n: number) => ENTERO.format(n);
/** 48,1 */
export const decimal = (n: number) => DECIMAL.format(n);

export function porcentaje(parte: number, total: number): number {
  return total > 0 ? (parte / total) * 100 : 0;
}

/** «61,1 %» */
export const textoPorcentaje = (parte: number, total: number) => `${decimal(porcentaje(parte, total))} %`;

/** «+12», «−8» (signo menos tipográfico) o «0». */
export const conSigno = (n: number) => (n > 0 ? `+${numero(n)}` : n < 0 ? `−${numero(-n)}` : "0");

export function plural(n: number, singular: string, pluralTexto = `${singular}s`) {
  return `${numero(n)} ${n === 1 ? singular : pluralTexto}`;
}
