// Fuentes que se sincronizan desde planillas de Google: qué columnas se leen de cada una y cómo
// se pasan a registros. Puro. Los encabezados son los relevados del Data Studio anterior
// (docs/fuentes.md).
//
// Minimización (D-004, D-008): nunca se leen nombre y apellido, DNI, CUIL, número de afiliado,
// correo, teléfono, domicilio ni CV. Tampoco las descripciones y observaciones libres, que
// pueden tener diagnósticos. Del censo y de la selección de personal solo se guardan conteos.
import { dia, edadA, entero, normalizarClave, texto, type Celda } from "./celdas.ts";
import type { AgenteCorte, Aviso } from "./corte.ts";
import type { Hoja } from "./datos-ejemplo.ts";
import { decimalDe, leerTabla, mesDePeriodo, siNo, textoDe, type Columna, type Registro } from "./tablas.ts";
import { RANGOS_EDAD } from "./dotacion.ts";

export const FUENTE_CIVITAS = {
  id: "civitas",
  nombre: "Civitas",
  planilla: "base GRH_TUCUMAN",
  descripcion: "La nómina, las altas y las bajas, leídas directo de la base de Civitas (D-010). Deja un corte por mes.",
} as const;

/** Las fuentes que son planillas de Google. */
export const FUENTES_PLANILLA = [
  { id: "altas", nombre: "Altas", planilla: "ALTAS", descripcion: "Ingresos de personal. Hoy es un export de Civitas en una planilla." },
  { id: "bajas", nombre: "Bajas", planilla: "BAJAS", descripcion: "Egresos con motivo y tiempo trabajado. Hoy es un export de Civitas en una planilla." },
  { id: "reubicaciones", nombre: "Reubicaciones", planilla: "LISTADO REUBICACION", descripcion: "Pases entre reparticiones, con motivo y estado." },
  { id: "controles", nombre: "Controles de personal", planilla: "INDICADORES AUDITORIAS", descripcion: "Auditorías de presentismo del Depto. de Auditoría Laboral." },
  { id: "licencias", nombre: "Licencias médicas", planilla: "DB_…_DataBase (Medicina Laboral)", descripcion: "Partes de Medicina Laboral. Se pueden cargar varias planillas, una por período." },
  { id: "evaluaciones", nombre: "Evaluaciones de desempeño", planilla: "INFORME CONTRATADOS", descripcion: "Evaluaciones de contratados por período y recontratación." },
  { id: "seleccion", nombre: "Selección de personal", planilla: "RELEVAMIENTO DE CURRICULUM", descripcion: "Postulaciones y entrevistas. Una planilla por proceso. Solo se guardan conteos." },
  { id: "censo", nombre: "Censo 2024", planilla: "CENSO MUNICIPAL TUCUMAN 2024", descripcion: "Censo del personal municipal. Solo se guardan conteos." },
] as const;

/** Todas las fuentes automáticas, en el orden en que se sincronizan: Civitas primero. */
export const FUENTES = [FUENTE_CIVITAS, ...FUENTES_PLANILLA] as const;

export type FuenteId = (typeof FUENTES)[number]["id"];
export type FuentePlanilla = (typeof FUENTES_PLANILLA)[number]["id"];
export const esFuente = (v: string): v is FuenteId => FUENTES.some((f) => f.id === v);

/**
 * Lo que Capital Humano pidió sacar del tablero para dejarlo enfocado en la nómina, las altas y
 * bajas y las auditorías (D-015). No se muestran ni se sincronizan; la lectura queda escrita por
 * si se vuelven a pedir.
 */
export const FUENTES_RETIRADAS: readonly FuenteId[] = ["reubicaciones", "licencias", "evaluaciones", "seleccion", "censo"];
export const FUENTES_EN_USO = FUENTES.filter((f) => !FUENTES_RETIRADAS.includes(f.id));
export const esFuenteEnUso = (v: string): v is FuenteId => esFuente(v) && !FUENTES_RETIRADAS.includes(v);

export interface Libro {
  titulo: string;
  hojas: Hoja[];
}

export interface Movimiento {
  tipo: "alta" | "baja";
  legajo: number;
  fecha: string;
  fecha_ingreso: string | null;
  convenio_codigo: number | null;
  convenio: string | null;
  categoria: string | null;
  reparticion_codigo: number | null;
  reparticion: string | null;
  secretaria: string | null;
  edad: number | null;
  motivo: string | null;
  motivo_codigo: string | null;
  anios_trabajados: number | null;
}

export interface Reubicacion {
  legajo: number | null;
  convenio: string | null;
  sexo: string | null;
  edad: number | null;
  origen: string | null;
  destino: string | null;
  secretaria_origen: string | null;
  secretaria_destino: string | null;
  motivo: string | null;
  estado: string | null;
  solicita: string | null;
  fecha_inicio: string | null;
  fecha_instrumento: string | null;
}

export interface Control {
  fecha: string;
  hora: string | null;
  turno: string | null;
  tipo: string | null;
  lugar: string | null;
  reparticion_codigo: number | null;
  reparticion: string | null;
  secretaria: string | null;
  auditados: number;
  presentes: number | null;
  ausentes: number | null;
  cumplio_horario: string | null;
  fin_de_semana: boolean;
  /** Las columnas con códigos de novedad (B1, D1-D3, L14…), con su cantidad. */
  novedades: Record<string, number>;
}

export interface Licencia {
  reparticion: string | null;
  codigo: string | null;
  tipo: string | null;
  fecha_parte: string | null;
  desde: string;
  hasta: string | null;
  dias: number | null;
  horas: number | null;
}

export interface Evaluacion {
  periodo: string;
  mes: string | null;
  legajo: number;
  evaluado: boolean | null;
  recontratado: boolean | null;
  nota: string | null;
  puntaje: number | null;
  reparticion: string | null;
  secretaria: string | null;
  convenio: string | null;
  funcion: string | null;
  faltas_con_aviso: number | null;
  faltas_sin_aviso: number | null;
  llegadas_tarde: number | null;
  competencias: Record<string, number>;
}

/** Un conteo agregado: así se guardan el censo y la selección de personal. */
export interface Conteo {
  grupo: string;
  dimension: string;
  categoria: string;
  cantidad: number;
}

export type Datos =
  | { fuente: "civitas"; fecha: string; filas: AgenteCorte[]; movimientos: Movimiento[] }
  | { fuente: "altas" | "bajas"; filas: Movimiento[] }
  | { fuente: "reubicaciones"; filas: Reubicacion[] }
  | { fuente: "controles"; filas: Control[] }
  | { fuente: "licencias"; filas: Licencia[] }
  | { fuente: "evaluaciones"; filas: Evaluacion[] }
  | { fuente: "seleccion" | "censo"; filas: Conteo[] };

export interface Interpretacion {
  datos: Datos;
  avisos: Aviso[];
}

/** Ninguna hoja de la planilla tiene las columnas que se esperan. */
export class FuenteIncompatible extends Error {
  readonly clave = "fuente-incompatible";
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "FuenteIncompatible";
  }
}

// --- utilidades ---------------------------------------------------------------------------

function tablas<K extends string>(libros: Libro[], columnas: Columna<K>[], que: string) {
  const encontradas: { libro: string; hoja: string; registros: Registro<K>[]; faltantes: K[] }[] = [];
  for (const l of libros)
    for (const h of l.hojas) {
      const t = leerTabla(h.filas, columnas);
      if (t && t.registros.length) encontradas.push({ libro: l.titulo, hoja: h.nombre, ...t });
    }
  if (!encontradas.length) {
    const req = columnas.filter((c) => c.requerida).map((c) => `«${c.encabezados[0]}»`);
    throw new FuenteIncompatible(`Ninguna hoja tiene las columnas de ${que} (${req.join(", ")}). Revisá que el link sea el de la planilla correcta.`);
  }
  return encontradas;
}

function avisoFaltantes(t: { hoja: string; faltantes: string[] }[], nombres: Record<string, string>): Aviso[] {
  const faltan = new Set(t.flatMap((x) => x.faltantes));
  return faltan.size
    ? [{ clave: "columnas-faltantes", mensaje: `Faltan columnas, que quedan sin dato: ${[...faltan].map((f) => nombres[f] ?? f).join(", ")}.` }]
    : [];
}

const sinDuplicados = <T>(filas: T[], clave: (f: T) => string) => {
  const vistos = new Set<string>();
  return filas.filter((f) => {
    const k = clave(f);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
};

const nombreCampo = (cols: Columna<string>[]) => Object.fromEntries(cols.map((c) => [c.campo, c.encabezados[0].toLowerCase()]));

// --- altas y bajas ------------------------------------------------------------------------

const COLS_MOV = [
  { campo: "legajo", encabezados: ["LEGAJO"], requerida: true },
  { campo: "ingreso", encabezados: ["INGRESO", "FECHA INGRESO"], requerida: true },
  { campo: "egreso", encabezados: ["EGRESO", "FECHA EGRESO"] },
  { campo: "conv", encabezados: ["CONV", "COD CONVENIO"] },
  { campo: "convenio", encabezados: ["CONVENIO"] },
  { campo: "categoria", encabezados: ["CATEGORIA", "CATEG"] },
  { campo: "cod_rep", encabezados: ["COD", "COD REP", "REPART"] },
  { campo: "reparticion", encabezados: ["REPARTICION"] },
  { campo: "secretaria", encabezados: ["SECRETARIA"] },
  { campo: "edad", encabezados: ["EDAD"] },
  { campo: "motivo", encabezados: ["MOTIVOBAJA", "MOTIVO BAJA", "MOTIVO"] },
  { campo: "cod_baja", encabezados: ["CODBAJA", "COD BAJA"] },
  { campo: "tiempo", encabezados: ["TIEMPO TRABAJADO"] },
] satisfies Columna<string>[];

/** «21 años», «21,4», 21.4 o «21 AÑOS 3 MESES» → años con un decimal. */
function aniosDe(valor: Celda): number | null {
  const n = decimalDe(valor);
  if (n !== null) return n;
  const t = normalizarClave(valor);
  const a = /(\d+) ANOS?/.exec(t);
  const m = /(\d+) MES(ES)?/.exec(t);
  if (!a && !m) return null;
  return Math.round(((a ? +a[1] : 0) + (m ? +m[1] / 12 : 0)) * 10) / 10;
}

function interpretarMovimientos(libros: Libro[], tipo: "alta" | "baja"): Interpretacion {
  const cols = tipo === "baja" ? COLS_MOV.map((c) => (c.campo === "egreso" ? { ...c, requerida: true } : c)) : COLS_MOV;
  const ts = tablas(libros, cols, tipo === "alta" ? "altas" : "bajas");
  let sinFecha = 0;
  const filas: Movimiento[] = [];
  for (const t of ts)
    for (const r of t.registros) {
      const legajo = entero(r.legajo);
      const ingreso = dia(r.ingreso);
      const fecha = tipo === "alta" ? ingreso : dia(r.egreso);
      if (!legajo || !fecha) {
        sinFecha++;
        continue;
      }
      const edad = entero(r.edad);
      filas.push({
        tipo,
        legajo,
        fecha,
        fecha_ingreso: ingreso,
        convenio_codigo: entero(r.conv),
        convenio: texto(r.convenio),
        categoria: textoDe(r.categoria),
        reparticion_codigo: entero(r.cod_rep),
        reparticion: texto(r.reparticion),
        secretaria: texto(r.secretaria),
        edad: edad !== null && edad >= 14 && edad <= 100 ? edad : null,
        motivo: tipo === "baja" ? texto(r.motivo) : null,
        motivo_codigo: tipo === "baja" ? textoDe(r.cod_baja) : null,
        anios_trabajados: tipo === "baja" ? aniosDe(r.tiempo) : null,
      });
    }
  const avisos = avisoFaltantes(
    ts.map((t) => ({ ...t, faltantes: t.faltantes.filter((f) => tipo === "baja" || !["egreso", "motivo", "cod_baja", "tiempo"].includes(f)) })),
    nombreCampo(cols),
  );
  if (sinFecha) avisos.push({ clave: "sin-fecha", mensaje: `${sinFecha} filas sin legajo o sin fecha de ${tipo === "alta" ? "ingreso" : "egreso"} no se cargaron.` });
  return { datos: { fuente: tipo === "alta" ? "altas" : "bajas", filas: sinDuplicados(filas, (f) => `${f.legajo}|${f.fecha}`) }, avisos };
}

// --- reubicaciones ------------------------------------------------------------------------

const COLS_REUB = [
  { campo: "legajo", encabezados: ["LEGAJO"], requerida: true },
  { campo: "origen", encabezados: ["ORIGEN"], requerida: true },
  { campo: "destino", encabezados: ["DESTINO"], requerida: true },
  { campo: "sec_origen", encabezados: ["SECRETARIA ORIGEN"] },
  { campo: "sec_destino", encabezados: ["SECRETARIA DESTINO"] },
  { campo: "convenio", encabezados: ["CONVENIO"] },
  { campo: "sexo", encabezados: ["SEXO"] },
  { campo: "edad", encabezados: ["EDAD"] },
  { campo: "motivo", encabezados: ["MOTIVO"] },
  { campo: "estado", encabezados: ["ESTADO"] },
  { campo: "solicita", encabezados: ["SOLICITA"] },
  { campo: "inicio", encabezados: ["FECHA INICIO"] },
  { campo: "instrumento", encabezados: ["FECHA INSTRUMENTO"] },
] satisfies Columna<string>[];

function interpretarReubicaciones(libros: Libro[]): Interpretacion {
  const ts = tablas(libros, COLS_REUB, "reubicaciones");
  const filas: Reubicacion[] = ts.flatMap((t) =>
    t.registros.map((r) => {
      const edad = entero(r.edad);
      return {
        legajo: entero(r.legajo),
        convenio: texto(r.convenio),
        sexo: sexoDe(r.sexo),
        edad: edad !== null && edad >= 14 && edad <= 100 ? edad : null,
        origen: textoDe(r.origen),
        destino: textoDe(r.destino),
        secretaria_origen: texto(r.sec_origen),
        secretaria_destino: texto(r.sec_destino),
        motivo: texto(r.motivo),
        estado: texto(r.estado),
        solicita: texto(r.solicita),
        fecha_inicio: dia(r.inicio),
        fecha_instrumento: dia(r.instrumento),
      };
    }),
  );
  return { datos: { fuente: "reubicaciones", filas }, avisos: avisoFaltantes(ts, nombreCampo(COLS_REUB)) };
}

function sexoDe(valor: Celda): string | null {
  const t = normalizarClave(valor);
  if (!t) return null;
  if (t === "F" || t.startsWith("FEM") || t === "MUJER") return "FEMENINO";
  if (t === "M" || t.startsWith("MASC") || t === "VARON" || t === "HOMBRE") return "MASCULINO";
  return "OTRO";
}

// --- controles de personal ---------------------------------------------------------------

const COLS_CTRL = [
  { campo: "fecha", encabezados: ["FECHA"], requerida: true },
  { campo: "auditados", encabezados: ["AUDITADOS"], requerida: true },
  { campo: "presentes", encabezados: ["PRESENTES"] },
  { campo: "ausentes", encabezados: ["AUSENTES"] },
  { campo: "hora", encabezados: ["HORA"] },
  { campo: "turno", encabezados: ["TURNO"] },
  { campo: "tipo", encabezados: ["TIPO"] },
  { campo: "lugar", encabezados: ["LUGAR"] },
  { campo: "cod_rep", encabezados: ["COD REP"] },
  { campo: "reparticion", encabezados: ["REPARTICION"] },
  { campo: "secretaria", encabezados: ["SECRETARIA"] },
  { campo: "cumplio", encabezados: ["CUMPLIO HORARIO"] },
  { campo: "finde", encabezados: ["FIN DE SEMANA"] },
] satisfies Columna<string>[];

/** Columnas de códigos de novedad del parte de auditoría: «B1», «D1 D3», «L14», «K», «51F DOCENTES». */
const ES_CODIGO = /^([A-Z]\d{0,2}( [A-Z]\d{1,2})?|\d{1,3}[A-Z] [A-Z ]+)$/;
/** Columnas que no se guardan: los nombres de quienes auditaron y los derivados de la fecha. */
const NO_GUARDAR_CTRL = new Set(["AUDITOR 1", "AUDITOR 2", "AUDITOR 3", "DIA", "DIA TEXTO", "MES", "CANT"]);

function interpretarControles(libros: Libro[]): Interpretacion {
  const ts = tablas(libros, COLS_CTRL, "controles de personal");
  let descartadas = 0;
  const filas: Control[] = [];
  for (const t of ts)
    for (const r of t.registros) {
      const fecha = dia(r.fecha);
      const auditados = entero(r.auditados);
      // Renglón de plantilla: tiene la fecha (y el mes y el día que salen de ella) pero el control
      // todavía no se cargó. No es un error: se saltea sin avisar.
      const vacio = (v: Celda | undefined) => v === null || v === undefined || String(v).trim() === "";
      if (auditados === null && [r.presentes, r.ausentes, r.hora, r.tipo, r.lugar, r.cod_rep, r.reparticion].every(vacio)) continue;
      if (!fecha || auditados === null || auditados < 0) {
        descartadas++;
        continue;
      }
      const novedades: Record<string, number> = {};
      for (const [k, v] of Object.entries(r.extras)) {
        if (NO_GUARDAR_CTRL.has(k) || !ES_CODIGO.test(k)) continue;
        const n = entero(v);
        if (n) novedades[k.replace(" ", "-")] = n;
      }
      const finde = siNo(r.finde);
      const diaSemana = new Date(`${fecha}T12:00:00Z`).getUTCDay();
      filas.push({
        fecha,
        hora: textoDe(r.hora),
        turno: texto(r.turno),
        tipo: texto(r.tipo),
        lugar: texto(r.lugar),
        reparticion_codigo: entero(r.cod_rep),
        reparticion: texto(r.reparticion),
        secretaria: texto(r.secretaria),
        auditados,
        presentes: entero(r.presentes),
        ausentes: entero(r.ausentes),
        cumplio_horario: texto(r.cumplio),
        fin_de_semana: finde ?? (diaSemana === 0 || diaSemana === 6),
        novedades,
      });
    }
  const avisos = avisoFaltantes(ts, nombreCampo(COLS_CTRL));
  if (descartadas) avisos.push({ clave: "filas-descartadas", mensaje: `${descartadas} filas sin fecha o sin cantidad de auditados no se cargaron.` });
  return { datos: { fuente: "controles", filas }, avisos };
}

// --- licencias (Medicina Laboral) --------------------------------------------------------

const COLS_LIC = [
  { campo: "desde", encabezados: ["FECHA DESDE"], requerida: true },
  { campo: "tipo", encabezados: ["DENOMINACION", "TIPO DE LICENCIA"], requerida: true },
  { campo: "hasta", encabezados: ["FECHA HASTA"] },
  { campo: "parte", encabezados: ["FECHA PARTE"] },
  { campo: "codigo", encabezados: ["COD NOVEDAD"] },
  { campo: "reparticion", encabezados: ["REP", "REPARTICION"] },
  { campo: "dias", encabezados: ["DIAS LABORABLES"] },
  { campo: "horas", encabezados: ["CANT HS"] },
  // Solo para no contar dos veces el mismo parte si aparece en dos planillas. No se guarda.
  { campo: "afiliado", encabezados: ["N DE AFILIADO", "NRO DE AFILIADO", "AFILIADO"] },
] satisfies Columna<string>[];

function interpretarLicencias(libros: Libro[]): Interpretacion {
  const ts = tablas(libros, COLS_LIC, "licencias");
  let descartadas = 0;
  const conClave: { clave: string; fila: Licencia }[] = [];
  for (const t of ts)
    for (const r of t.registros) {
      const desde = dia(r.desde);
      if (!desde) {
        descartadas++;
        continue;
      }
      const fila: Licencia = {
        reparticion: textoDe(r.reparticion),
        codigo: textoDe(r.codigo),
        tipo: texto(r.tipo),
        fecha_parte: dia(r.parte),
        desde,
        hasta: dia(r.hasta),
        dias: decimalDe(r.dias),
        horas: decimalDe(r.horas),
      };
      conClave.push({ clave: `${textoDe(r.afiliado) ?? `fila-${conClave.length}`}|${fila.codigo}|${desde}|${fila.hasta}`, fila });
    }
  const filas = sinDuplicados(conClave, (x) => x.clave).map((x) => x.fila);
  const avisos = avisoFaltantes(
    ts.map((t) => ({ ...t, faltantes: t.faltantes.filter((f) => f !== "afiliado") })),
    nombreCampo(COLS_LIC),
  );
  if (descartadas) avisos.push({ clave: "filas-descartadas", mensaje: `${descartadas} filas sin «Fecha Desde» no se cargaron.` });
  if (conClave.length > filas.length)
    avisos.push({ clave: "repetidas", mensaje: `${conClave.length - filas.length} licencias aparecían en más de una planilla y se contaron una vez.` });
  return { datos: { fuente: "licencias", filas }, avisos };
}

// --- evaluaciones de desempeño -----------------------------------------------------------

const COLS_EVAL = [
  { campo: "legajo", encabezados: ["LEGAJO"], requerida: true },
  { campo: "periodo", encabezados: ["PERIODO"] },
  { campo: "evaluado", encabezados: ["EVALUADO"] },
  { campo: "recontratado", encabezados: ["FUE RECONTRATADO"] },
  { campo: "nota", encabezados: ["NOTA"] },
  { campo: "puntaje", encabezados: ["PUNTAJE"] },
  { campo: "reparticion", encabezados: ["REPARTICION"] },
  { campo: "secretaria", encabezados: ["SECRETARIA"] },
  { campo: "convenio", encabezados: ["CONVENIO"] },
  { campo: "funcion", encabezados: ["FUNCION"] },
  { campo: "faltas_con", encabezados: ["FALTAS CON AVISO"] },
  { campo: "faltas_sin", encabezados: ["FALTAS SIN AVISO"] },
  { campo: "tarde", encabezados: ["LLEGADAS TARDE"] },
] satisfies Columna<string>[];

/** Columnas de las hojas por período que no son competencias (o que no se guardan). */
const NO_COMPETENCIA = new Set([
  "APELLIDO Y NOMBRE", "COD", "CANT", "DISCAPACIDAD", "CERTIFICADO DE ANTECEDENTES PENALES", "EXPTE CERTIFICADO DE ANTECEDENTES", "ABANDONO DE TRABAJO",
]);

function interpretarEvaluaciones(libros: Libro[]): Interpretacion {
  const ts = tablas(libros, COLS_EVAL, "evaluaciones");
  const porClave = new Map<string, Evaluacion>();
  let sinPeriodo = 0;
  for (const t of ts)
    for (const r of t.registros) {
      const legajo = entero(r.legajo);
      // Las hojas por período («12/2024») pueden no tener la columna PERIODO: vale el nombre de la hoja.
      const periodo = textoDe(r.periodo) ?? (mesDePeriodo(t.hoja) ? texto(t.hoja) : null);
      if (!legajo || !periodo) {
        if (legajo) sinPeriodo++;
        continue;
      }
      const competencias: Record<string, number> = {};
      for (const [k, v] of Object.entries(r.extras)) {
        if (NO_COMPETENCIA.has(k) || k.startsWith("OBSERVACION")) continue;
        const n = decimalDe(v);
        if (n !== null && n >= 0 && n <= 100) competencias[k] = n;
      }
      const clave = `${legajo}|${periodo}`;
      const previa = porClave.get(clave);
      const nueva: Evaluacion = {
        periodo,
        mes: mesDePeriodo(periodo),
        legajo,
        evaluado: siNo(r.evaluado),
        recontratado: siNo(r.recontratado),
        nota: texto(r.nota),
        puntaje: decimalDe(r.puntaje),
        reparticion: texto(r.reparticion),
        secretaria: texto(r.secretaria),
        convenio: texto(r.convenio),
        funcion: texto(r.funcion),
        faltas_con_aviso: entero(r.faltas_con),
        faltas_sin_aviso: entero(r.faltas_sin),
        llegadas_tarde: entero(r.tarde),
        competencias,
      };
      // El histórico y la hoja del período se completan entre sí: gana el primer dato no vacío.
      porClave.set(clave, previa ? combinar(previa, nueva) : nueva);
    }
  const avisos: Aviso[] = [];
  if (sinPeriodo) avisos.push({ clave: "sin-periodo", mensaje: `${sinPeriodo} filas sin período no se cargaron.` });
  return { datos: { fuente: "evaluaciones", filas: [...porClave.values()] }, avisos };
}

function combinar(a: Evaluacion, b: Evaluacion): Evaluacion {
  const r = { ...a, competencias: { ...b.competencias, ...a.competencias } };
  for (const k of Object.keys(b) as (keyof Evaluacion)[]) if (r[k] === null && b[k] !== null) Object.assign(r, { [k]: b[k] });
  return r;
}

// --- conteos (censo y selección) ---------------------------------------------------------

const RANGO_EDAD = (edad: number | null) => {
  if (edad === null) return null;
  const limites = [30, 40, 50, 60, 65];
  const i = limites.findIndex((l) => edad < l);
  return RANGOS_EDAD[i < 0 ? RANGOS_EDAD.length - 1 : i];
};

function contar(grupo: string, registros: Record<string, string | null>[]): Conteo[] {
  const mapa = new Map<string, Conteo>();
  for (const r of registros)
    for (const [dimension, categoria] of Object.entries(r)) {
      if (categoria === null) continue;
      const k = `${dimension}|${categoria}`;
      const c = mapa.get(k) ?? { grupo, dimension, categoria, cantidad: 0 };
      c.cantidad++;
      mapa.set(k, c);
    }
  return [...mapa.values()];
}

const COLS_CENSO = [
  { campo: "sexo", encabezados: ["SEXO"], requerida: true },
  { campo: "nivel", encabezados: ["NIVEL EDUCATIVO"], requerida: true },
  { campo: "edad", encabezados: ["EDAD"] },
  { campo: "nacimiento", encabezados: ["FECHA DE NACIMIENTO"] },
  { campo: "modalidad", encabezados: ["MODALIDAD DE CONTRATACION"] },
  { campo: "municipio", encabezados: ["MUNICIPIO DONDE POSEE DOMICILIO REAL"] },
  { campo: "estado_civil", encabezados: ["ESTADO CIVIL"] },
  { campo: "discapacidad", encabezados: ["DISCAPACIDAD"] },
  { campo: "otro_trabajo", encabezados: ["TIENE OTRO TRABAJO FUERA DEL MUNICIPIO*"] },
  { campo: "horario", encabezados: ["EN QUE HORARIO CUMPLE TAREAS EN EL MUNICIPIO*"] },
  { campo: "reparticion", encabezados: ["REPARTICION DE PRESTACION DE SERVICIOS"] },
] satisfies Columna<string>[];

/** Sí / No a partir de una respuesta libre: vacío o «NO…» es no; cualquier otra cosa, sí. */
const respuestaSiNo = (v: Celda) => {
  const b = siNo(v);
  if (b !== null) return b ? "Sí" : "No";
  return texto(v) ? "Sí" : "No";
};

function resumirCenso(libros: Libro[]): Interpretacion {
  const ts = tablas(libros, COLS_CENSO, "el censo");
  // Hay dos hojas con las respuestas (Hoja1 y Sheet1): se toma la más completa para no contar dos veces.
  const t = ts.reduce((a, b) => (b.registros.length > a.registros.length ? b : a));
  const avisos = avisoFaltantes([t], nombreCampo(COLS_CENSO));
  if (ts.length > 1) avisos.push({ clave: "otras-hojas", mensaje: `Se usó la hoja «${t.hoja}» (${t.registros.length} respuestas); las otras ${ts.length - 1} se ignoraron.` });
  const registros = t.registros.map((r) => {
    const nacimiento = dia(r.nacimiento);
    const edad = entero(r.edad) ?? (nacimiento ? edadA(nacimiento, "2024-12-31") : null);
    return {
      total: "Censados",
      sexo: sexoDe(r.sexo),
      rango_edad: RANGO_EDAD(edad !== null && edad >= 14 && edad <= 100 ? edad : null),
      nivel_educativo: texto(r.nivel),
      modalidad: texto(r.modalidad),
      municipio: texto(r.municipio),
      estado_civil: texto(r.estado_civil),
      // Dato sensible: solo si declaró o no, nunca cuál (D-008).
      discapacidad: respuestaSiNo(r.discapacidad),
      otro_trabajo: respuestaSiNo(r.otro_trabajo),
      horario: texto(r.horario),
      reparticion: texto(r.reparticion),
    };
  });
  return { datos: { fuente: "censo", filas: contar("2024", registros) }, avisos };
}

const COLS_SEL = [
  { campo: "marca", encabezados: ["MARCA TEMPORAL"] },
  { campo: "entrevistado", encabezados: ["ENTREVISTADO"], requerida: true },
  { campo: "contestado", encabezados: ["CONTESTADO"] },
  { campo: "aplica", encabezados: ["APLICA"] },
  { campo: "tentativo", encabezados: ["TENTATIVO"] },
  { campo: "pasan", encabezados: ["PASAN", "PASA"] },
  { campo: "sexo", encabezados: ["SEXO"] },
  { campo: "edad", encabezados: ["EDAD"] },
  { campo: "nivel", encabezados: ["NIVEL EDUCATIVO"] },
  { campo: "localidad", encabezados: ["LOCALIDAD"] },
  { campo: "promedio", encabezados: ["PROMEDIO"] },
] satisfies Columna<string>[];

export const ETAPAS_SELECCION = ["Postulaciones", "Contestaron", "Aplican", "Entrevistados", "Tentativos", "Pasan de etapa"] as const;

function resumirSeleccion(libros: Libro[]): Interpretacion {
  const avisos: Aviso[] = [];
  const conteos: Conteo[] = [];
  for (const libro of libros) {
    const ts = tablas([libro], COLS_SEL, "postulaciones");
    // Cada planilla es un proceso. Las hojas (respuestas, entrevistas, tentativos) son vistas de la
    // misma lista: se toma la que tiene más filas.
    const t = ts.reduce((a, b) => (b.registros.length > a.registros.length ? b : a));
    const proceso = libro.titulo.replace(/\s*-\s*$/, "").trim() || "Proceso sin nombre";
    const registros = t.registros.map((r) => {
      const edad = entero(r.edad);
      const promedio = decimalDe(r.promedio);
      const etapa = (b: boolean | null, nombre: string) => (b ? nombre : null);
      return {
        etapa_postulaciones: "Postulaciones",
        etapa_contestaron: etapa(siNo(r.contestado), "Contestaron"),
        etapa_aplican: etapa(siNo(r.aplica), "Aplican"),
        etapa_entrevistados: etapa(siNo(r.entrevistado), "Entrevistados"),
        etapa_tentativos: etapa(siNo(r.tentativo), "Tentativos"),
        etapa_pasan: etapa(siNo(r.pasan), "Pasan de etapa"),
        sexo: sexoDe(r.sexo),
        rango_edad: RANGO_EDAD(edad !== null && edad >= 14 && edad <= 100 ? edad : null),
        nivel_educativo: texto(r.nivel),
        localidad: texto(r.localidad),
        promedio: promedio === null ? null : String(Math.round(promedio)),
      };
    });
    // Las etapas van todas a la misma dimensión para dibujar el embudo.
    for (const c of contar(proceso, registros)) conteos.push(c.dimension.startsWith("etapa_") ? { ...c, dimension: "etapa" } : c);
    avisos.push(...avisoFaltantes([t], nombreCampo(COLS_SEL)).map((a) => ({ ...a, mensaje: `${proceso}: ${a.mensaje}` })));
  }
  return { datos: { fuente: "seleccion", filas: conteos }, avisos };
}

// --- entrada única -----------------------------------------------------------------------

/** Pasa los libros de una fuente a registros. Lanza FuenteIncompatible si no reconoce ninguna hoja. */
export function interpretarFuente(fuente: FuentePlanilla, libros: Libro[]): Interpretacion {
  switch (fuente) {
    case "altas":
      return interpretarMovimientos(libros, "alta");
    case "bajas":
      return interpretarMovimientos(libros, "baja");
    case "reubicaciones":
      return interpretarReubicaciones(libros);
    case "controles":
      return interpretarControles(libros);
    case "licencias":
      return interpretarLicencias(libros);
    case "evaluaciones":
      return interpretarEvaluaciones(libros);
    case "censo":
      return resumirCenso(libros);
    case "seleccion":
      return resumirSeleccion(libros);
  }
}

/** ID de una planilla de Google a partir del link completo, o el ID solo. */
export function idDePlanilla(valor: string): string | null {
  const t = valor.trim();
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(t);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(t) ? t : null;
}
