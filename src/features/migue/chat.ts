import { decimal, numero } from "@/lib/formato";
import { buscarEnLaGuia, guiaDelTablero, pantalla as pantallaPorId, PANTALLAS, simplificar } from "./ayuda";
import { interpretarRespuesta, type EnlaceMigue } from "./enlaces";
import { DEFINICIONES, ejecutarHerramienta, interpretarLlamada, type LlamadaInterpretada, type ServiciosHerramientas } from "./herramientas";
import { MENSAJE_DATO_PERSONAL, tieneDatoPersonal, type Turno } from "./limites";
import { armarMensajes, pedirAlModelo, type ConexionModelo, type MensajeModelo } from "./openrouter";
import { INSTRUCCIONES_CHAT } from "./prompts";
import type { ResultadoConsulta } from "./registro";
import { contarConsulta, type DependenciasTope } from "./tope";

/**
 * Una pregunta al chat de Migue, de punta a punta (estándar DIA 05, como CementerIA
 * src/lib/migue/interno.ts):
 *
 * 1. Con DNI, CUIL, teléfono o correo se rechaza: no viaja ni se guarda.
 * 2. Con modelo y dentro del tope: el modelo, con la guía del tablero y las herramientas de solo
 *    lectura, hasta que contesta (con un máximo de vueltas y de tiempo).
 * 3. Sin modelo (sin clave, falló o se pasó el tope): la herramienta elegida por palabras y la
 *    respuesta armada acá; si no corresponde ninguna, la guía. Migue contesta peor, pero contesta.
 *
 * Las preguntas de cada pantalla (ayuda.ts) no llegan acá: se contestan en el navegador.
 */

const VUELTAS_MAXIMAS = 4;
const PLAZO_MS = 40_000;
const MINIMO_PARA_UNA_VUELTA_MS = 8_000;
export const MAXIMO_TOKENS_CHAT = 700;

export interface DependenciasChat {
  conexion: ConexionModelo;
  tope: DependenciasTope;
  servicios: ServiciosHerramientas;
  ahora?: () => Date;
}

export interface PedidoChat {
  pregunta: string;
  historial: Turno[];
  /** El id de la pantalla a la vista, ya validado. */
  pantalla: string | null;
}

export interface RespuestaMigue {
  respuesta: string;
  enlaces: EnlaceMigue[];
  resultado: ResultadoConsulta;
  /** Hubo una respuesta con contenido (para el tablero de Migues). */
  resuelta: boolean;
  herramientas: string[];
  modelo: string | null;
  tokensEntrada: number | null;
  tokensSalida: number | null;
}

/** Los enlaces que puede llevar una respuesta: las pantallas del tablero (sin Usuarios, que no todos ven). */
export function validadorDelTablero(administra: boolean) {
  const rutas = new Map(PANTALLAS.filter((p) => administra || p.id !== "usuarios").map((p) => [p.ruta, p.nombre]));
  return (href: string): string | null => rutas.get(href) ?? null;
}

// ── Sin modelo ─────────────────────────────────────────────────────────

/** Qué herramienta corresponde a la pregunta, sin modelo. Pura. */
export function herramientaSinModelo(pregunta: string): LlamadaInterpretada | null {
  const s = simplificar(pregunta);
  const anio = /\b(20\d{2})\b/.exec(s)?.[1];
  const periodo = { anio: anio ? Number(anio) : null, secretaria: null };
  if (/\b(auditori|control|ausen|ausentismo|presentes)\w*/.test(s)) return { ok: true, id: "local", nombre: "auditorias", argumentos: periodo };
  if (/\b(altas?|bajas?|ingres|egres|renunci|jubila|movimiento)\w*/.test(s) && !/\bcorte\b/.test(s)) {
    return { ok: true, id: "local", nombre: "altas_y_bajas", argumentos: periodo };
  }
  if (/\b(evoluci|historic|creci|cambio)\w*/.test(s)) return { ok: true, id: "local", nombre: "evolucion_nomina", argumentos: { secretaria: null, convenio: null } };
  if (/\b(cuant[oa]s? (agentes|empleados|personas|trabajadores)|dotacion|nomina|plantel|agentes)\b/.test(s)) {
    return { ok: true, id: "local", nombre: "nomina", argumentos: { corte: null, secretaria: null, convenio: null } };
  }
  return null;
}

type Datos = Record<string, unknown>;
const lista = (x: unknown): Datos[] => (Array.isArray(x) ? (x as Datos[]) : []);
const pct = (x: unknown) => (typeof x === "number" ? `${decimal(x)} %` : "-");
const num = (x: unknown) => (typeof x === "number" ? numero(x) : "-");
const primeros = (x: unknown, n: number) =>
  lista(x)
    .slice(0, n)
    .map((d) => `${d.etiqueta} (${num(d.cantidad)})`)
    .join(", ");

/** La respuesta en palabras de lo que devolvió una herramienta, sin modelo. Pura. */
export function textoDeResultado(nombre: string, d: Datos): string {
  if (typeof d.error === "string") return d.error;
  switch (nombre) {
    case "nomina": {
      const c = d.comparacion as Datos | undefined;
      const partes = [`En el corte del ${d.corte} hay **${num(d.total)} agentes** en la dotación, con una edad promedio de ${typeof d.edadPromedio === "number" ? decimal(d.edadPromedio) : "-"} años.`];
      if (c && typeof c.altas === "number") partes.push(`Respecto del corte del ${c.corteAnterior}: ${num(c.altas)} altas y ${num(c.bajas)} bajas por legajo.`);
      partes.push(`Por convenio: ${primeros(d.porConvenio, 6)}.`);
      return partes.join(" ");
    }
    case "evolucion_nomina": {
      const puntos = lista(d.puntos);
      if (!puntos.length) return "No hay fechas con datos para mostrar la evolución.";
      const primero = puntos[0];
      const ultimo = puntos[puntos.length - 1];
      return `La dotación pasó de ${num(primero.total)} agentes (${primero.fecha}) a ${num(ultimo.total)} (${ultimo.fecha}). El detalle está en **Evolución**.`;
    }
    case "altas_y_bajas":
      return `En ${d.periodo} hubo **${num(d.altas)} altas** y **${num(d.bajas)} bajas** (saldo ${num(d.saldo)}). Motivos de baja más frecuentes: ${primeros(d.motivosBaja, 3) || "sin dato"}.`;
    case "auditorias":
      return `En ${d.periodo} se hicieron **${num(d.controles)} controles**, con ${num(d.auditados)} agentes auditados y ${num(d.ausentes)} ausentes: un ausentismo de **${pct(d.ausentismo)}**.`;
  }
  return "";
}

const RESPALDO =
  "Esa no la tengo. Mirá las preguntas de esta pantalla, que tienen la respuesta escrita, o preguntame por la nómina, las altas y bajas o las auditorías.";

const ENLACE_DE_HERRAMIENTA: Record<string, EnlaceMigue> = {
  nomina: { href: "/", etiqueta: "Resumen" },
  evolucion_nomina: { href: "/evolucion", etiqueta: "Evolución" },
  altas_y_bajas: { href: "/movimientos", etiqueta: "Movimientos" },
  auditorias: { href: "/auditorias", etiqueta: "Auditorías" },
};

async function sinModelo(pregunta: string, servicios: ServiciosHerramientas) {
  const llamada = herramientaSinModelo(pregunta);
  if (llamada?.ok) {
    const r = await ejecutarHerramienta(llamada, servicios);
    const enlace = ENLACE_DE_HERRAMIENTA[llamada.nombre];
    return { respuesta: textoDeResultado(llamada.nombre, r.datos), enlaces: enlace ? [enlace] : [], resuelta: typeof r.datos.error !== "string", herramientas: [llamada.nombre] };
  }
  const guia = buscarEnLaGuia(pregunta, 2);
  if (guia.length) return { respuesta: guia.map((e) => `**${e.titulo}** (${e.pantalla}): ${e.texto}`).join("\n\n"), enlaces: [], resuelta: true, herramientas: ["como_se_usa"] };
  return { respuesta: RESPALDO, enlaces: [], resuelta: false, herramientas: [] };
}

// ── La pregunta ────────────────────────────────────────────────────────

export async function responderChat(deps: DependenciasChat, usuario: { id: string; administra: boolean }, pedido: PedidoChat): Promise<RespuestaMigue> {
  const vacia = { herramientas: [] as string[], modelo: null, tokensEntrada: null, tokensSalida: null };
  if (tieneDatoPersonal(pedido.pregunta)) return { respuesta: MENSAJE_DATO_PERSONAL, enlaces: [], resultado: "rechazada", resuelta: false, ...vacia };

  let resultadoSinModelo: ResultadoConsulta = "fallback";
  if (deps.conexion.clave) {
    const tope = await contarConsulta(deps.tope, usuario.id);
    if (!tope.permitido) resultadoSinModelo = "tope";
    else {
      const conModelo = await conElModelo(deps, usuario, pedido);
      if (conModelo) return conModelo;
    }
  }
  const r = await sinModelo(pedido.pregunta, deps.servicios);
  const aviso = resultadoSinModelo === "tope" ? "Por esta hora ya hice muchas consultas al modelo; te contesto con lo que tengo a mano.\n\n" : "";
  return { respuesta: `${aviso}${r.respuesta}`, enlaces: r.enlaces, resultado: resultadoSinModelo, resuelta: r.resuelta, ...vacia, herramientas: r.herramientas };
}

const FECHA_TUCUMAN = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Tucuman", day: "numeric", month: "long", year: "numeric" });

async function conElModelo(deps: DependenciasChat, usuario: { id: string; administra: boolean }, pedido: PedidoChat): Promise<RespuestaMigue | null> {
  const ahora = deps.ahora?.() ?? new Date();
  const empezo = Date.now();
  const p = pantallaPorId(pedido.pantalla);
  const mensajes: MensajeModelo[] = armarMensajes(
    [
      INSTRUCCIONES_CHAT,
      `Con quién hablás: una persona del equipo de Capital Humano${usuario.administra ? " que administra las cuentas del tablero" : ""}. No sabés su nombre ni hace falta.\nHoy es ${FECHA_TUCUMAN.format(ahora)}. Está en la pantalla «${p.nombre}» (${p.ruta}): si dice «acá» o «esta pantalla», es ésa.`,
      `GUÍA DEL TABLERO (las pantallas, qué muestran y las dudas comunes):\n\n${guiaDelTablero()}`,
    ],
    pedido.historial,
    pedido.pregunta,
  );
  const herramientas: string[] = [];
  let tokensEntrada = 0;
  let tokensSalida = 0;
  let huboTokens = false;
  let modelo: string | null = null;
  let ultimos: Array<{ nombre: string; datos: Datos }> = [];

  for (let vuelta = 0; vuelta < VUELTAS_MAXIMAS; vuelta++) {
    if (Date.now() - empezo > PLAZO_MS - MINIMO_PARA_UNA_VUELTA_MS) break;
    const r = await pedirAlModelo(deps.conexion, { mensajes, herramientas: DEFINICIONES, maxTokens: MAXIMO_TOKENS_CHAT });
    if (!r) return null;
    modelo = r.modelo;
    if (r.tokensEntrada !== null || r.tokensSalida !== null) huboTokens = true;
    tokensEntrada += r.tokensEntrada ?? 0;
    tokensSalida += r.tokensSalida ?? 0;

    if (r.llamadas.length) {
      mensajes.push({ role: "assistant", content: r.contenido, tool_calls: r.llamadas });
      ultimos = [];
      for (const llamada of r.llamadas.slice(0, 4)) {
        const interpretada = interpretarLlamada(llamada);
        const resultado = await ejecutarHerramienta(interpretada, deps.servicios);
        if (interpretada.ok) herramientas.push(interpretada.nombre);
        ultimos.push({ nombre: interpretada.nombre, datos: resultado.datos });
        mensajes.push({ role: "tool", tool_call_id: llamada.id, content: JSON.stringify(resultado.datos) });
      }
      // El formato exige una respuesta por cada llamada: las de más se contestan vacías.
      for (const llamada of r.llamadas.slice(4)) mensajes.push({ role: "tool", tool_call_id: llamada.id, content: JSON.stringify({ error: "Demasiadas consultas juntas: pedí de a una." }) });
      continue;
    }

    const interpretada = interpretarRespuesta(r.contenido ?? "", validadorDelTablero(usuario.administra));
    if (!interpretada.texto) return null;
    return {
      respuesta: interpretada.texto,
      enlaces: interpretada.enlaces,
      resultado: interpretada.sinRespuesta ? "sin_respuesta" : "respondida",
      resuelta: !interpretada.sinRespuesta,
      herramientas,
      modelo,
      tokensEntrada: huboTokens ? tokensEntrada : null,
      tokensSalida: huboTokens ? tokensSalida : null,
    };
  }
  // Se quedó pidiendo herramientas sin contestar: lo último que consultó, en palabras.
  const textos = ultimos.map((u) => textoDeResultado(u.nombre, u.datos)).filter(Boolean);
  if (!textos.length) return null;
  return {
    respuesta: textos.join("\n\n"),
    enlaces: [],
    resultado: "fallback",
    resuelta: true,
    herramientas,
    modelo,
    tokensEntrada: huboTokens ? tokensEntrada : null,
    tokensSalida: huboTokens ? tokensSalida : null,
  };
}
