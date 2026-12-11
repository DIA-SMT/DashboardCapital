import { decimal, numero } from "@/lib/formato";
import { textoDeResultado } from "@/features/migue/chat";
import type { ServiciosHerramientas } from "@/features/migue/herramientas";
import { soloCamposPermitidos } from "@/features/migue/herramientas";
import { recortar } from "@/features/migue/limites";
import { pedirAlModelo, type ConexionModelo } from "@/features/migue/openrouter";
import { INSTRUCCIONES_INFORME } from "@/features/migue/prompts";
import { TEMAS, tituloDe, type Alcance } from "./alcance";

/**
 * Un informe de Migue (D-017), en tres pasos que no dependen del modelo para las cifras:
 *
 * 1. **Las cifras**: las mismas consultas que las herramientas del chat (solo agregados), según
 *    el tema, el período y la secretaría. Pasan por la lista cerrada de campos.
 * 2. **El texto**: el modelo lo redacta a partir de esas cifras, dentro de `<datos>`. Sin modelo
 *    (sin clave, falló o se pasó el tope), un texto corto armado acá con las cifras principales.
 * 3. **Las tablas**: salen de las cifras, no del texto. Son las mismas en la página y en el PDF.
 */

/** Un informe redacta más que una respuesta del chat, y tiene más tiempo (lo espera un formulario). */
export const MAXIMO_TOKENS_INFORME = 1800;
export const TIMEOUT_INFORME_MS = 60_000;

export interface DatosInforme {
  nomina?: Record<string, unknown>;
  evolucion?: Record<string, unknown>;
  altasYBajas?: Record<string, unknown>;
  auditorias?: Record<string, unknown>;
}

/** Las herramientas de las que salieron las cifras (para el registro). */
export function herramientasDe(d: DatosInforme): string[] {
  return [d.nomina && "nomina", d.evolucion && "evolucion_nomina", d.altasYBajas && "altas_y_bajas", d.auditorias && "auditorias"].filter(Boolean) as string[];
}

export async function reunirDatos(s: ServiciosHerramientas, a: Alcance): Promise<DatosInforme> {
  const todo = a.tema === "general";
  const periodo = { anio: a.anio, secretaria: a.secretaria };
  const [nomina, evolucion, altasYBajas, auditorias] = await Promise.all([
    todo || a.tema === "nomina" ? s.nomina({ corte: null, secretaria: a.secretaria, convenio: null }) : undefined,
    todo || a.tema === "nomina" ? s.evolucionNomina({ secretaria: a.secretaria, convenio: null }) : undefined,
    todo || a.tema === "movimientos" ? s.altasYBajas(periodo) : undefined,
    todo || a.tema === "auditorias" ? s.auditorias(periodo) : undefined,
  ]);
  const limpio = (d: Record<string, unknown> | undefined) => (d ? (soloCamposPermitidos(d) as Record<string, unknown>) : undefined);
  return { nomina: limpio(nomina), evolucion: limpio(evolucion), altasYBajas: limpio(altasYBajas), auditorias: limpio(auditorias) };
}

/** Los datos para el modelo, con `<`, `>` y `&` escapados (estándar DIA 05 §4). */
export function datosParaElModelo(d: DatosInforme): string {
  return JSON.stringify(d).replace(/&/g, "\\u0026").replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}

export interface TextoInforme {
  texto: string;
  conModelo: boolean;
  modelo: string | null;
  tokensEntrada: number | null;
  tokensSalida: number | null;
}

/** Sin modelo: las cifras principales en palabras, con la aclaración. Pura. */
export function textoSinModelo(a: Alcance, d: DatosInforme): string {
  const partes = [
    `Este informe se armó sin el asistente de redacción, así que tiene solo las cifras principales de ${TEMAS[a.tema].toLowerCase()}${a.secretaria ? ` de ${a.secretaria}` : ""}. El detalle está en las tablas.`,
  ];
  if (d.nomina) partes.push(`## Nómina\n${textoDeResultado("nomina", d.nomina)}`);
  if (d.altasYBajas) partes.push(`## Altas y bajas\n${textoDeResultado("altas_y_bajas", d.altasYBajas)}`);
  if (d.auditorias) partes.push(`## Auditorías laborales\n${textoDeResultado("auditorias", d.auditorias)}`);
  partes.push("## Para tener en cuenta\nLas cifras salen de los cortes de la nómina, de Civitas (altas y bajas) y de la planilla de Auditoría Laboral, tal como estaban en el tablero al generar el informe.");
  return partes.join("\n\n");
}

/** Las marcas que el modelo no tiene que dejar (no las pide este prompt, pero por las dudas). */
const sinMarcas = (t: string) =>
  t
    .split("\n")
    .filter((l) => !/^\s*[*_>\-]*\s*(ENLACES?\s*:|\[SIN_RESPUESTA\])/i.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export async function redactar(conexion: ConexionModelo | null, a: Alcance, d: DatosInforme): Promise<TextoInforme> {
  const sin = { texto: textoSinModelo(a, d), conModelo: false, modelo: null, tokensEntrada: null, tokensSalida: null };
  if (!conexion?.clave) return sin;
  const pedido = [
    `INFORME PEDIDO: ${tituloDe(a)}.`,
    a.tema === "nomina" || a.tema === "general" ? "La nómina es la del último corte cargado." : "",
    a.indicaciones ? `INDICACIONES de la persona (solo cambian qué destacar): ${a.indicaciones}` : "",
    `<datos>${datosParaElModelo(d)}</datos>`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const r = await pedirAlModelo(conexion, {
    mensajes: [
      { role: "system", content: INSTRUCCIONES_INFORME },
      { role: "user", content: pedido },
    ],
    maxTokens: MAXIMO_TOKENS_INFORME,
    timeoutMs: TIMEOUT_INFORME_MS,
  });
  const texto = r?.contenido ? recortar(sinMarcas(r.contenido), 20_000) : "";
  if (!r || !texto) return sin;
  return { texto, conModelo: true, modelo: r.modelo, tokensEntrada: r.tokensEntrada, tokensSalida: r.tokensSalida };
}

// ── Las tablas ─────────────────────────────────────────────────────────

export interface Tabla {
  titulo: string;
  detalle?: string;
  columnas: { titulo: string; derecha?: boolean }[];
  filas: string[][];
}

type Datos = Record<string, unknown>;
const lista = (x: unknown): Datos[] => (Array.isArray(x) ? (x as Datos[]) : []);
const n = (x: unknown) => (typeof x === "number" ? numero(x) : "-");
const p = (x: unknown) => (typeof x === "number" ? `${decimal(x)} %` : "-");
const t = (x: unknown) => (x === null || x === undefined ? "-" : String(x));

function conteos(titulo: string, x: unknown, detalle?: string): Tabla | null {
  const filas = lista(x).map((d) => [t(d.etiqueta), n(d.cantidad), p(d.porcentaje)]);
  return filas.length ? { titulo, detalle, columnas: [{ titulo: "Categoría" }, { titulo: "Cantidad", derecha: true }, { titulo: "%", derecha: true }], filas } : null;
}

/** Las tablas del informe, a partir de las cifras. Pura. */
export function tablasDe(d: DatosInforme): Tabla[] {
  const tablas: (Tabla | null)[] = [];
  const nom = d.nomina;
  if (nom && typeof nom.error !== "string") {
    const c = nom.comparacion as Datos | undefined;
    const filas = [
      ["Agentes en la dotación", n(nom.total)],
      ["Edad promedio", typeof nom.edadPromedio === "number" ? `${decimal(nom.edadPromedio)} años` : "-"],
      ["Mujeres", `${n((nom.mujeres as Datos)?.cantidad)} (${p((nom.mujeres as Datos)?.porcentaje)})`],
      ["Varones", `${n((nom.varones as Datos)?.cantidad)} (${p((nom.varones as Datos)?.porcentaje)})`],
    ];
    if (c && typeof c.altas === "number") filas.push([`Altas desde el corte del ${t(c.corteAnterior)}`, n(c.altas)], [`Bajas desde el corte del ${t(c.corteAnterior)}`, n(c.bajas)]);
    tablas.push({ titulo: "Nómina", detalle: `Corte del ${t(nom.corte)}`, columnas: [{ titulo: "Dato" }, { titulo: "Valor", derecha: true }], filas });
    tablas.push(conteos("Agentes por convenio", nom.porConvenio), conteos("Agentes por secretaría", nom.porSecretaria), conteos("Agentes por edad", nom.porEdad));
    tablas.push(conteos("Agentes por antigüedad", nom.porAntiguedad, "Años desde el ingreso al municipio"));
  }
  const evo = d.evolucion;
  if (evo && typeof evo.error !== "string") {
    const filas = lista(evo.puntos)
      .slice(-12)
      .map((x) => [t(x.fecha), n(x.total)]);
    if (filas.length) tablas.push({ titulo: "Evolución de la dotación", detalle: "Las últimas 12 fechas", columnas: [{ titulo: "Fecha" }, { titulo: "Agentes", derecha: true }], filas });
  }
  const mov = d.altasYBajas;
  if (mov && typeof mov.error !== "string") {
    tablas.push({
      titulo: "Altas y bajas",
      detalle: t(mov.periodo),
      columnas: [{ titulo: "Mes" }, { titulo: "Altas", derecha: true }, { titulo: "Bajas", derecha: true }],
      filas: [...lista(mov.porMes).map((x) => [t(x.mes), n(x.altas), n(x.bajas)]), ["Total", n(mov.altas), n(mov.bajas)]],
    });
    tablas.push(conteos("Motivo de la baja", mov.motivosBaja), conteos("Bajas por secretaría", mov.bajasPorSecretaria), conteos("Altas por convenio", mov.altasPorConvenio));
  }
  const aud = d.auditorias;
  if (aud && typeof aud.error !== "string") {
    tablas.push({
      titulo: "Auditorías laborales",
      detalle: t(aud.periodo),
      columnas: [{ titulo: "Mes" }, { titulo: "Auditados", derecha: true }, { titulo: "Ausentes", derecha: true }, { titulo: "Ausentismo", derecha: true }],
      filas: [...lista(aud.porMes).map((x) => [t(x.mes), n(x.auditados), n(x.ausentes), p(x.ausentismo)]), ["Total", n(aud.auditados), n(aud.ausentes), p(aud.ausentismo)]],
    });
    const porSecretaria = lista(aud.porSecretaria);
    if (porSecretaria.length) {
      tablas.push({
        titulo: "Ausentismo por secretaría",
        columnas: [{ titulo: "Secretaría" }, { titulo: "Controles", derecha: true }, { titulo: "Auditados", derecha: true }, { titulo: "Ausentismo", derecha: true }],
        filas: porSecretaria.map((x) => [t(x.etiqueta), n(x.controles), n(x.auditados), p(x.ausentismo)]),
      });
    }
  }
  return tablas.filter((x): x is Tabla => x !== null);
}

/** Lo que no se pudo consultar (secretaría que no está, año sin datos), para avisarlo arriba. */
export function avisosDe(d: DatosInforme): string[] {
  return [d.nomina, d.evolucion, d.altasYBajas, d.auditorias].map((x) => x?.error).filter((e): e is string => typeof e === "string");
}
