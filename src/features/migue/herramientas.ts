import { GRUPOS, type Grupo } from "@/domain/dotacion";
import { log, resumenError } from "@/lib/log";
import { buscarEnLaGuia, simplificar } from "./ayuda";
import type { DefinicionHerramienta, LlamadaHerramienta } from "./openrouter";

/**
 * Las herramientas de Migue (estándar DIA 05 §1: solo lectura y lista blanca de campos):
 *
 * - **Solo cifras agregadas** del tablero: totales y conteos por convenio, secretaría, sexo, edad,
 *   antigüedad, motivo, mes. Nunca un legajo ni un dato de un agente (D-004).
 * - Cada una llama a las consultas que ya usan las páginas (src/features/migue/datos.ts), con
 *   los parámetros validados acá. Nada de SQL que arme el modelo.
 * - **Dos barreras para lo que sale**: cada salida se arma campo por campo, y además pasa por
 *   `soloCamposPermitidos`, que descarta toda clave fuera de CAMPOS_PERMITIDOS.
 * - Los errores (secretaría que no existe, año sin datos) vuelven como `{ error }` para que el
 *   modelo se lo cuente a la persona.
 */

export const NOMBRES_HERRAMIENTAS = ["nomina", "evolucion_nomina", "altas_y_bajas", "auditorias", "catalogo", "como_se_usa"] as const;
export type NombreHerramienta = (typeof NOMBRES_HERRAMIENTAS)[number];

const CONVENIOS = ["todos", ...GRUPOS] as const;

const SECRETARIA = {
  type: "string",
  description: "El nombre de la secretaría como figura en el catálogo, o vacío para todas. Si no sabés el nombre exacto, primero pedí el catálogo.",
};
const ANIO = {
  type: "string",
  description: "Un año con datos (por ejemplo «2025»), o vacío para los últimos 12 meses con datos.",
};

export const DEFINICIONES: DefinicionHerramienta[] = [
  {
    type: "function",
    function: {
      name: "catalogo",
      description: "Lo que hay para consultar: las fechas de los cortes de la nómina, las secretarías, los grupos de convenio y los años con altas y bajas y con auditorías.",
      strict: true,
      parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "nomina",
      description:
        "La dotación en un corte: total, edad promedio, mujeres y varones, agentes por convenio, por secretaría, por rango de edad, por antigüedad y por nivel educativo, y la comparación con el corte anterior (altas y bajas por legajo).",
      strict: true,
      parameters: {
        type: "object",
        properties: {
          corte: { type: "string", description: "La fecha del corte (AAAA-MM-DD), o vacío para el último." },
          secretaria: SECRETARIA,
          convenio: { type: "string", enum: [...CONVENIOS], description: "Un grupo de convenio, o «todos»." },
        },
        required: ["corte", "secretaria", "convenio"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "evolucion_nomina",
      description: "El total de agentes de la dotación en cada fecha (cortes y, sin filtros, los registros anteriores de la planilla), del más viejo al más nuevo.",
      strict: true,
      parameters: {
        type: "object",
        properties: { secretaria: SECRETARIA, convenio: { type: "string", enum: [...CONVENIOS], description: "Un grupo de convenio, o «todos»." } },
        required: ["secretaria", "convenio"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "altas_y_bajas",
      description:
        "Las altas y bajas de personal de Civitas en un período: totales, saldo, por mes, motivos de baja, por secretaría, por convenio, años trabajados y edad al irse.",
      strict: true,
      parameters: { type: "object", properties: { anio: ANIO, secretaria: SECRETARIA }, required: ["anio", "secretaria"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "auditorias",
      description:
        "Los controles de personal de Auditoría Laboral en un período: controles, auditados, ausentes, ausentismo (%), por mes, por secretaría, novedades, turnos y tipos de control.",
      strict: true,
      parameters: { type: "object", properties: { anio: ANIO, secretaria: SECRETARIA }, required: ["anio", "secretaria"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "como_se_usa",
      description: "Cómo se usa el tablero o qué muestra una pantalla, según la guía.",
      strict: true,
      parameters: {
        type: "object",
        properties: { tema: { type: "string", description: "Qué quiere saber, en pocas palabras (por ejemplo «filtrar por convenio»)." } },
        required: ["tema"],
        additionalProperties: false,
      },
    },
  },
];

// ── La lista cerrada ────────────────────────────────────────────────────

/** Todas las claves que puede tener la salida de una herramienta, en cualquier nivel. Sumar una es una decisión. */
export const CAMPOS_PERMITIDOS: ReadonlySet<string> = new Set([
  "error",
  "mensaje",
  "nota",
  // Catálogo y filtros
  "cortes",
  "ultimoCorte",
  "secretarias",
  "convenios",
  "aniosAltasYBajas",
  "ultimaAltaOBaja",
  "aniosAuditorias",
  "ultimaAuditoria",
  "corte",
  "secretaria",
  "convenio",
  "periodo",
  "desde",
  "hasta",
  // Conteos
  "etiqueta",
  "cantidad",
  "porcentaje",
  "fecha",
  "mes",
  "total",
  // Nómina
  "edadPromedio",
  "mujeres",
  "varones",
  "conFuncion",
  "fueraDeDotacion",
  "comparacion",
  "corteAnterior",
  "totalAnterior",
  "altas",
  "bajas",
  "saldo",
  "porConvenio",
  "porSecretaria",
  "porEdad",
  "porAntiguedad",
  "porNivelEducativo",
  "puntos",
  // Altas y bajas
  "porMes",
  "motivosBaja",
  "bajasPorSecretaria",
  "altasPorSecretaria",
  "altasPorConvenio",
  "bajasPorConvenio",
  "aniosTrabajadosAlIrse",
  "edadAlIrse",
  // Auditorías
  "controles",
  "auditados",
  "ausentes",
  "ausentismo",
  "finDeSemana",
  "novedades",
  "turnos",
  "tipos",
  // Guía
  "encontrado",
  "pantalla",
  "titulo",
  "texto",
]);

/** La segunda barrera: copia el valor dejando solo las claves de la lista, en cualquier nivel. */
export function soloCamposPermitidos(valor: unknown): unknown {
  if (valor === null || typeof valor === "string" || typeof valor === "boolean") return valor;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (Array.isArray(valor)) return valor.map(soloCamposPermitidos).filter((v) => v !== undefined);
  if (typeof valor === "object" && Object.getPrototypeOf(valor) === Object.prototype) {
    const salida: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(valor)) {
      if (!CAMPOS_PERMITIDOS.has(clave)) continue;
      const limpio = soloCamposPermitidos(v);
      if (limpio !== undefined) salida[clave] = limpio;
    }
    return salida;
  }
  return undefined;
}

// ── Lo que pide el modelo ───────────────────────────────────────────────

export interface ArgsNomina {
  corte: string | null;
  secretaria: string | null;
  convenio: Grupo | null;
}
export interface ArgsEvolucion {
  secretaria: string | null;
  convenio: Grupo | null;
}
export interface ArgsPeriodo {
  anio: number | null;
  secretaria: string | null;
}

export type LlamadaInterpretada =
  | { ok: true; id: string; nombre: "catalogo"; argumentos: Record<string, never> }
  | { ok: true; id: string; nombre: "nomina"; argumentos: ArgsNomina }
  | { ok: true; id: string; nombre: "evolucion_nomina"; argumentos: ArgsEvolucion }
  | { ok: true; id: string; nombre: "altas_y_bajas" | "auditorias"; argumentos: ArgsPeriodo }
  | { ok: true; id: string; nombre: "como_se_usa"; argumentos: { tema: string } }
  | { ok: false; id: string; nombre: string; error: string };

function textoCorto(valor: unknown, largo: number): string | null {
  if (typeof valor !== "string") return null;
  const t = valor.replace(/\s+/g, " ").trim();
  return t && t.length <= largo ? t : null;
}

const opcional = (valor: unknown, largo: number) => (valor === undefined || valor === null || valor === "" ? null : textoCorto(valor, largo));

function convenio(valor: unknown): Grupo | null | undefined {
  if (valor === undefined || valor === null || valor === "" || valor === "todos") return null;
  return (GRUPOS as readonly unknown[]).includes(valor) ? (valor as Grupo) : undefined;
}

function anio(valor: unknown): number | null | undefined {
  if (valor === undefined || valor === null || valor === "") return null;
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1990 && n <= 2100 ? n : undefined;
}

/** Lee un pedido de herramienta: nombre ofrecido y argumentos con la forma de su esquema. Pura. */
export function interpretarLlamada(llamada: LlamadaHerramienta): LlamadaInterpretada {
  const { id } = llamada;
  const nombre = llamada.function.name;
  if (!(NOMBRES_HERRAMIENTAS as readonly string[]).includes(nombre)) return { ok: false, id, nombre, error: `No hay ninguna herramienta «${nombre.slice(0, 40)}».` };
  let args: unknown;
  try {
    args = JSON.parse(llamada.function.arguments || "{}");
  } catch {
    return { ok: false, id, nombre, error: "Los argumentos no son JSON válido. Volvé a pedirla." };
  }
  if (typeof args !== "object" || args === null || Array.isArray(args)) return { ok: false, id, nombre, error: "Los argumentos tienen que ser un objeto." };
  const a = args as Record<string, unknown>;
  const secretaria = opcional(a.secretaria, 120);
  if (a.secretaria && secretaria === null) return { ok: false, id, nombre, error: "La secretaría tiene que tener hasta 120 letras." };
  switch (nombre as NombreHerramienta) {
    case "catalogo":
      return { ok: true, id, nombre: "catalogo", argumentos: {} };
    case "nomina": {
      const corte = opcional(a.corte, 10);
      if (corte !== null && !/^\d{4}-\d{2}-\d{2}$/.test(corte)) return { ok: false, id, nombre, error: "El corte tiene que ser una fecha AAAA-MM-DD, o vacío para el último." };
      const c = convenio(a.convenio);
      if (c === undefined) return { ok: false, id, nombre, error: `El convenio tiene que ser uno de: ${CONVENIOS.join(", ")}.` };
      return { ok: true, id, nombre: "nomina", argumentos: { corte, secretaria, convenio: c } };
    }
    case "evolucion_nomina": {
      const c = convenio(a.convenio);
      if (c === undefined) return { ok: false, id, nombre, error: `El convenio tiene que ser uno de: ${CONVENIOS.join(", ")}.` };
      return { ok: true, id, nombre: "evolucion_nomina", argumentos: { secretaria, convenio: c } };
    }
    case "altas_y_bajas":
    case "auditorias": {
      const n = anio(a.anio);
      if (n === undefined) return { ok: false, id, nombre, error: "El año tiene que ser como «2025», o vacío para los últimos 12 meses." };
      return { ok: true, id, nombre: nombre as "altas_y_bajas" | "auditorias", argumentos: { anio: n, secretaria } };
    }
    case "como_se_usa": {
      const tema = textoCorto(a.tema, 200);
      return tema ? { ok: true, id, nombre: "como_se_usa", argumentos: { tema } } : { ok: false, id, nombre, error: "Falta el tema (hasta 200 letras)." };
    }
  }
}

/**
 * La secretaría pedida, entre las que existen: igual sin tildes ni mayúsculas, o la única que la
 * contiene. Null si no se encuentra o es ambigua. Pura.
 */
export function resolverSecretaria(pedida: string, existentes: readonly string[]): string | null {
  const s = simplificar(pedida).replace(/^secretaria (de |del )?/, "").trim();
  const exacta = existentes.find((e) => simplificar(e) === simplificar(pedida) || simplificar(e).replace(/^secretaria (de |del )?/, "") === s);
  if (exacta) return exacta;
  const contienen = existentes.filter((e) => simplificar(e).includes(s));
  return contienen.length === 1 ? contienen[0] : null;
}

// ── Lo que hacen ────────────────────────────────────────────────────────

/** Las consultas que usan (la app pasa las de datos.ts; las pruebas, las suyas). Devuelven objetos planos. */
export interface ServiciosHerramientas {
  catalogo: () => Promise<Record<string, unknown>>;
  nomina: (a: ArgsNomina) => Promise<Record<string, unknown>>;
  evolucionNomina: (a: ArgsEvolucion) => Promise<Record<string, unknown>>;
  altasYBajas: (a: ArgsPeriodo) => Promise<Record<string, unknown>>;
  auditorias: (a: ArgsPeriodo) => Promise<Record<string, unknown>>;
}

export interface ResultadoHerramienta {
  /** Lo que lee el modelo, ya filtrado por la lista cerrada. */
  datos: Record<string, unknown>;
}

async function correr(llamada: Extract<LlamadaInterpretada, { ok: true }>, s: ServiciosHerramientas): Promise<Record<string, unknown>> {
  switch (llamada.nombre) {
    case "catalogo":
      return s.catalogo();
    case "nomina":
      return s.nomina(llamada.argumentos);
    case "evolucion_nomina":
      return s.evolucionNomina(llamada.argumentos);
    case "altas_y_bajas":
      return s.altasYBajas(llamada.argumentos);
    case "auditorias":
      return s.auditorias(llamada.argumentos);
    case "como_se_usa": {
      const encontrado = buscarEnLaGuia(llamada.argumentos.tema, 3).map((e) => ({ pantalla: e.pantalla, titulo: e.titulo, texto: e.texto }));
      return encontrado.length ? { encontrado } : { mensaje: "La guía no dice nada sobre eso." };
    }
  }
}

/** Corre una herramienta ya interpretada y devuelve lo que lee el modelo, filtrado. Nunca tira. */
export async function ejecutarHerramienta(llamada: LlamadaInterpretada, servicios: ServiciosHerramientas): Promise<ResultadoHerramienta> {
  if (!llamada.ok) return { datos: { error: llamada.error } };
  try {
    return { datos: soloCamposPermitidos(await correr(llamada, servicios)) as Record<string, unknown> };
  } catch (error) {
    log("migue.herramienta_fallo", { herramienta: llamada.nombre, error: resumenError(error) });
    return { datos: { error: "No pude consultar eso ahora. Probá de nuevo en un rato." } };
  }
}
