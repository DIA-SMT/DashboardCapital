// Interpretación de un corte de nómina: la hoja que se exporta de Civitas (o una hoja con fecha
// de la planilla vieja, que tiene las mismas columnas más los nombres resueltos).
import { dia, edadA, entero, normalizarClave, texto, type Celda } from "./celdas.ts";

export interface AgenteCorte {
  legajo: number;
  convenio_codigo: number | null;
  situacion: string | null;
  reparticion_codigo: number | null;
  reparticion: string | null;
  secretaria: string | null;
  lugar_trabajo_codigo: number | null;
  reparticion_trabajo: string | null;
  secretaria_trabajo: string | null;
  categoria: number | null;
  fecha_nacimiento: string | null;
  edad: number | null;
  sexo: "FEMENINO" | "MASCULINO" | "OTRO" | null;
  antiguedad_anios: number | null;
  fecha_ingreso: string | null;
  fecha_fin_contrato: string | null;
  fecha_egreso: string | null;
  funcion: string | null;
  agrupamiento: string | null;
  localidad: string | null;
  tipo_titulo: string | null;
  nivel_titulo: string | null;
  titulo: string | null;
}

export interface Aviso {
  clave: string;
  mensaje: string;
}

/** Un problema que impide cargar el archivo. El mensaje se muestra tal cual a quien lo subió. */
export class ErrorImportacion extends Error {
  // Sin «parameter properties»: Node las rechaza al quitar los tipos (scripts).
  readonly clave: string;
  constructor(clave: string, mensaje: string) {
    super(mensaje);
    this.name = "ErrorImportacion";
    this.clave = clave;
  }
}

type Tipo = "entero" | "texto" | "dia";
type Campo = keyof AgenteCorte;

/**
 * Encabezados que se reconocen para cada campo, ya normalizados (normalizarClave).
 * Los nombres son los de la planilla «BASE DE DATOS-TABLERO» y los del export de Civitas.
 * No se leen nombre, CUIL, calle, número ni teléfono (D-004).
 */
const COLUMNAS: { campo: Exclude<Campo, "edad" | "funcion">; tipo: Tipo; encabezados: string[]; importante?: boolean }[] = [
  { campo: "legajo", tipo: "entero", encabezados: ["LEGAJO"] },
  { campo: "convenio_codigo", tipo: "entero", encabezados: ["CONV", "COD CONVENIO", "CODIGO CONVENIO"] },
  { campo: "situacion", tipo: "texto", encabezados: ["SIT LABORAL", "SITUACION LABORAL"] },
  { campo: "reparticion_codigo", tipo: "entero", encabezados: ["REPART", "COD REPARTICION"], importante: true },
  { campo: "reparticion", tipo: "texto", encabezados: ["REPARTICION DE DEPENDENCIA", "REPARTICION DE DEPENDENCIA PRESUPUESTARIA", "REPARTICION"], importante: true },
  { campo: "secretaria", tipo: "texto", encabezados: ["SECRETARIA DEPENDENCIA", "SECRETARIA DE DEPENDENCIA", "SECRETARIA"], importante: true },
  { campo: "lugar_trabajo_codigo", tipo: "entero", encabezados: ["LUGARTRAB", "LUGAR TRAB", "COD LUGAR DE TRABAJO"] },
  { campo: "reparticion_trabajo", tipo: "texto", encabezados: ["LUGAR DE TRABAJO", "REPARTICION DE TRABAJO"] },
  { campo: "secretaria_trabajo", tipo: "texto", encabezados: ["SECRETARIA DE TRABAJO", "SECRETARIA LUGAR DE TRABAJO"] },
  { campo: "categoria", tipo: "entero", encabezados: ["CATEG", "CATEGORIA"], importante: true },
  { campo: "fecha_nacimiento", tipo: "dia", encabezados: ["FECHA NAC", "FECHA DE NACIMIENTO", "FECHA NACIMIENTO"] },
  { campo: "sexo", tipo: "texto", encabezados: ["SEXO"], importante: true },
  { campo: "antiguedad_anios", tipo: "entero", encabezados: ["ANTIG A", "ANTIGUEDAD"] },
  { campo: "fecha_ingreso", tipo: "dia", encabezados: ["FECHA INGRESO", "FECHA DE INGRESO", "FECHA INGRES"] },
  { campo: "fecha_fin_contrato", tipo: "dia", encabezados: ["FECHA FIN CONTRATO", "FECHA FIN CONT"] },
  { campo: "fecha_egreso", tipo: "dia", encabezados: ["FECHA EGRESO", "FECHA DE EGRESO"] },
  { campo: "agrupamiento", tipo: "texto", encabezados: ["AGRUPAMIENTO"] },
  { campo: "localidad", tipo: "texto", encabezados: ["LOCALIDAD"], importante: true },
  { campo: "tipo_titulo", tipo: "texto", encabezados: ["TIPO DE TITULO", "TIPO TITULO"] },
  { campo: "nivel_titulo", tipo: "texto", encabezados: ["NIVEL TITULO", "NIVEL DE TITULO", "NIVEL EDUCATIVO"], importante: true },
  { campo: "titulo", tipo: "texto", encabezados: ["TITULO"] },
];

const NOMBRE_COLUMNA: Partial<Record<Campo, string>> = {
  reparticion_codigo: "Repart",
  reparticion: "Repartición de dependencia",
  secretaria: "Secretaría dependencia",
  categoria: "Categ",
  sexo: "Sexo",
  localidad: "Localidad",
  nivel_titulo: "Nivel título",
  edad: "Edad o Fecha Nac",
  funcion: "FUNCION",
};

/** Fila de encabezados: la primera de las 15 primeras que tenga una celda «Legajo». */
export function filaEncabezados(filas: Celda[][]): number {
  return filas.slice(0, 15).findIndex((f) => f.some((c) => normalizarClave(c) === "LEGAJO"));
}

export function esHojaDeCorte(filas: Celda[][]): boolean {
  const i = filaEncabezados(filas);
  return i >= 0 && filas[i].some((c) => normalizarClave(c) === "CONV");
}

function sexo(valor: Celda): AgenteCorte["sexo"] {
  const t = normalizarClave(valor);
  if (!t) return null;
  if (["F", "FEMENINO", "MUJER"].includes(t)) return "FEMENINO";
  if (["M", "MASCULINO", "VARON", "HOMBRE"].includes(t)) return "MASCULINO";
  return "OTRO";
}

const LEER: Record<Tipo, (c: Celda) => string | number | null> = { entero, texto, dia: (c) => dia(c) };

/**
 * Convierte las filas de una hoja en agentes. Devuelve también los avisos (columnas que faltan,
 * legajos repetidos…). Tira ErrorImportacion si la hoja no se puede usar.
 */
export function interpretarCorte(filas: Celda[][], fechaCorte: string): { agentes: AgenteCorte[]; avisos: Aviso[] } {
  const iEnc = filaEncabezados(filas);
  if (iEnc < 0) {
    throw new ErrorImportacion("sin-encabezados", "No encontramos la fila de encabezados: tiene que haber una columna «Legajo» en las primeras 15 filas.");
  }
  const encabezados = filas[iEnc].map(normalizarClave);
  const indice = (opciones: string[]) => {
    for (const o of opciones) {
      const i = encabezados.indexOf(o);
      if (i >= 0) return i;
    }
    return -1;
  };

  const posicion = new Map<Campo, number>();
  for (const c of COLUMNAS) posicion.set(c.campo, indice(c.encabezados));
  if (posicion.get("convenio_codigo")! < 0) {
    throw new ErrorImportacion("sin-convenio", "Falta la columna «Conv» con el código de convenio: sin ella no se puede contar la dotación.");
  }
  // «Funcion» aparece dos veces en la planilla: el código (Civitas) y el nombre (FUNCION). Se usa
  // la última, que es el nombre; si todo lo que trae son números, es el código y no sirve.
  const iFunciones = encabezados.flatMap((e, i) => (e === "FUNCION" ? [i] : []));
  const iFuncion = iFunciones.at(-1) ?? -1;
  const iEdad = encabezados.indexOf("EDAD");

  const datos = filas.slice(iEnc + 1);
  const funcionEsCodigo =
    iFuncion >= 0 && datos.filter((f) => texto(f[iFuncion] ?? null)).every((f) => entero(f[iFuncion] ?? null) !== null);

  const agentes: AgenteCorte[] = [];
  const vistos = new Set<number>();
  let sinLegajo = 0;
  let repetidos = 0;
  for (const fila of datos) {
    if (fila.every((c) => texto(c) === null && typeof c !== "number")) continue;
    const valor = (campo: Campo, tipo: Tipo) => {
      const i = posicion.get(campo) ?? -1;
      return i >= 0 ? LEER[tipo](fila[i] ?? null) : null;
    };
    const legajo = valor("legajo", "entero") as number | null;
    if (legajo === null || legajo <= 0) {
      sinLegajo++;
      continue;
    }
    if (vistos.has(legajo)) {
      repetidos++;
      continue;
    }
    vistos.add(legajo);
    const a = { legajo } as AgenteCorte;
    for (const c of COLUMNAS) {
      if (c.campo === "legajo") continue;
      if (c.campo === "sexo") a.sexo = sexo(fila[posicion.get("sexo")!] ?? null);
      else (a as unknown as Record<string, unknown>)[c.campo] = valor(c.campo, c.tipo);
    }
    if (posicion.get("sexo")! < 0) a.sexo = null;
    a.funcion = iFuncion >= 0 && !funcionEsCodigo ? texto(fila[iFuncion] ?? null) : null;
    // La edad se calcula a la fecha del corte; la columna EDAD queda como respaldo.
    const edad = a.fecha_nacimiento ? edadA(a.fecha_nacimiento, fechaCorte) : iEdad >= 0 ? entero(fila[iEdad] ?? null) : null;
    a.edad = edad !== null && edad >= 14 && edad <= 100 ? edad : null;
    agentes.push(a);
  }

  if (agentes.length === 0) {
    throw new ErrorImportacion("sin-agentes", "La hoja no tiene ningún agente con legajo debajo de los encabezados.");
  }

  const avisos: Aviso[] = [];
  const faltan = COLUMNAS.filter((c) => c.importante && posicion.get(c.campo)! < 0).map((c) => NOMBRE_COLUMNA[c.campo] ?? c.campo);
  if (iEdad < 0 && posicion.get("fecha_nacimiento")! < 0) faltan.push(NOMBRE_COLUMNA.edad!);
  if (iFuncion < 0 || funcionEsCodigo) faltan.push(NOMBRE_COLUMNA.funcion!);
  if (faltan.length) {
    avisos.push({ clave: "columnas-faltantes", mensaje: `No vinieron estas columnas y sus indicadores quedan vacíos: ${faltan.join(", ")}.` });
  }
  if (sinLegajo) avisos.push({ clave: "sin-legajo", mensaje: `Se salteó ${sinLegajo === 1 ? "1 fila" : `${sinLegajo} filas`} sin legajo.` });
  if (repetidos) {
    avisos.push({ clave: "legajos-repetidos", mensaje: `${repetidos === 1 ? "1 legajo aparece" : `${repetidos} legajos aparecen`} más de una vez: se tomó la primera fila.` });
  }
  return { agentes, avisos };
}

/**
 * Fecha a partir del nombre de una hoja de la planilla («02-12-2026», «25-11»). Si falta el año
 * se usa `anioPorDefecto`.
 */
export function fechaDeNombreHoja(nombre: string, anioPorDefecto?: number): string | null {
  const m = /^\s*(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?\s*$/.exec(nombre);
  if (!m) return null;
  const anio = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : anioPorDefecto;
  if (!anio) return null;
  return dia(`${m[1]}/${m[2]}/${anio}`);
}
