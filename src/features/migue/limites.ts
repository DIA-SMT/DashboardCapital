/**
 * Los límites de Migue, escritos una sola vez (estándar DIA 05 §1 y §6, como CementerIA
 * src/lib/migue/limites.ts). Los lee el chat, que no deja escribir más, y la ruta, que rechaza lo
 * que llegue más largo igual. Sin imports del servidor: lo usa también el navegador.
 */

/** La pregunta en el chat (lo interno de la DIA). */
export const LARGO_MAXIMO_PREGUNTA = 600;

/** Lo que se le puede pedir de más a un informe («destacá el ausentismo»). */
export const LARGO_MAXIMO_INDICACIONES = 300;

/** Los turnos anteriores que se le mandan al modelo. */
export const TURNOS_DE_MEMORIA = 8;

/** Cada turno viejo se recorta: importa de qué se hablaba, no el párrafo entero. */
export const LARGO_TURNO = 600;

/** Lo que se guarda de la pregunta y de la respuesta en consultas_migue. */
export const LARGO_REGISTRO = 500;

// ── Datos personales ────────────────────────────────────────────────────
// Un DNI, un CUIL, un teléfono o un correo no tienen por qué viajar al proveedor del modelo ni
// quedar en el registro (D-004). La pregunta que los trae se rechaza entera. La forma: siete
// dígitos o más, con hasta tres caracteres de separación. Antes de mirar se pasa a NFKC (dígitos de
// ancho completo) y se apartan las fechas, que no son el teléfono de nadie.

const FECHAS = [/\b\d{4}-\d{1,2}-\d{1,2}\b/g, /\b\d{1,2}[-./]\d{1,2}[-./]\d{2,4}\b/g, /\b(?:19|20)\d{2}\b/g];

const DOCUMENTO_O_TELEFONO = /\+?\d(?:[\s._()\-]{0,3}\d){6,}/;
const CORREO = /[^\s@]+\s*@\s*[^\s@]+\.[^\s@]+|\S+\s*\(?\s*\barroba\b\s*\)?\s*\S+/i;

function sinFechas(texto: string): string {
  let limpio = texto.normalize("NFKC");
  for (const patron of FECHAS) limpio = limpio.replace(patron, " ");
  return limpio;
}

/** Si el texto trae algo con forma de DNI, CUIL, teléfono o correo. */
export function tieneDatoPersonal(texto: string): boolean {
  const limpio = sinFechas(texto);
  return DOCUMENTO_O_TELEFONO.test(limpio) || CORREO.test(limpio);
}

export const MENSAJE_DATO_PERSONAL =
  "No escribas DNI, CUIL, teléfonos ni correos acá: la pregunta viaja al proveedor del modelo y queda en el registro. Tampoco hacen falta: el tablero solo tiene cifras de la nómina, sin datos de cada agente.";

/**
 * Los nombres presentados («soy Ana Pérez», «me llamo…») se tapan antes de guardar la pregunta. No
 * atrapa todos los nombres: por eso además se guarda poco y por 90 días.
 */
export function taparNombresPresentados(texto: string): string {
  return texto
    .replace(/\b([Ss]oy|[Mm]e llamo|[Mm]i nombre es)\s+((?:\p{Lu}[\p{L}'-]*\s*){1,3})/gu, (_, presentacion: string) => `${presentacion} [nombre] `)
    .replace(/\s{2,}/g, " ")
    .replace(/\] ([,.;:])/g, "]$1")
    .trim();
}

/** Recorta sin dejar un emoji partido a la mitad (Postgres rechaza el pedazo suelto). */
export function recortar(texto: string, largo: number): string {
  return texto.slice(0, largo).replace(/[\uD800-\uDBFF]$/, "");
}

/** Un turno de la conversación, como lo manda el chat. */
export interface Turno {
  rol: "usuario" | "migue";
  texto: string;
}

/**
 * El hilo de la conversación, saneado. Llega del navegador: se valida la forma, se descartan los
 * turnos que no la cumplen y se recorta. Una pregunta anterior con un dato personal tampoco viaja.
 */
export function historialValido(crudo: unknown): Turno[] {
  if (!Array.isArray(crudo)) return [];
  return crudo
    .filter(
      (t): t is Turno =>
        typeof t === "object" &&
        t !== null &&
        ((t as { rol?: unknown }).rol === "usuario" || (t as { rol?: unknown }).rol === "migue") &&
        typeof (t as { texto?: unknown }).texto === "string" &&
        (t as { texto: string }).texto.trim() !== "",
    )
    .filter((t) => t.rol === "migue" || !tieneDatoPersonal(t.texto))
    .slice(-TURNOS_DE_MEMORIA)
    .map((t) => ({ rol: t.rol, texto: recortar(t.texto, LARGO_TURNO) }));
}
