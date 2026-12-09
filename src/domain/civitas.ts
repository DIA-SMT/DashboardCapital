// La nómina, las altas y las bajas leídas de la base de Civitas (GRH_TUCUMAN, D-010). Puro: el
// lector (src/features/sincronizacion/civitas.ts) trae las tablas como hojas y acá se pasan a
// agentes y movimientos. Sin alias `@/`: lo importan los scripts.
//
// Minimización (D-004, D-010): de Civitas se leen solo códigos y fechas laborales del legajo y
// los nombres de los catálogos. El identificador de persona se usa en memoria para no contar dos
// veces a un docente con dos cargos, y se descarta. Sexo, fecha de nacimiento, localidad y
// título están en otra base (personas_produccion), a la que el tablero no accede: se completan con
// el último corte subido a mano de cada legajo (completarDatosPersonales).
import { dia, edadA, entero, normalizarClave, texto, type Celda } from "./celdas.ts";
import type { AgenteCorte, Aviso } from "./corte.ts";
import { FuenteIncompatible, type Libro, type Movimiento } from "./fuentes.ts";

/** Las hojas que arma el lector, con sus encabezados (los alias de la consulta). */
export const HOJAS_CIVITAS = {
  LEGAJOS: [
    "LEGAJO", "PERSONA", "CONVENIO", "REGIMEN", "SECTOR", "LUGAR", "CATEGORIA", "AGRUPAMIENTO", "ANTIGUEDAD",
    "INGRESO", "EGRESO", "FIN_CONTRATO", "ULTIMA_LIQUIDACION", "MOTIVO_BAJA",
  ],
  CONVENIOS: ["CODIGO", "NOMBRE"],
  SECTORES: ["CODIGO", "NOMBRE", "SECRETARIA"],
  SECRETARIAS: ["CODIGO", "NOMBRE"],
  LUGARES: ["CODIGO", "NOMBRE"],
  MOTIVOS_BAJA: ["CODIGO", "NOMBRE"],
  /** De los legajos que pasaron al convenio 5: el último convenio y repartición que tuvieron antes, según el historial. */
  ANTERIOR_A_LA_BAJA: ["LEGAJO", "CONVENIO", "SECTOR"],
} as const;

type NombreHoja = keyof typeof HOJAS_CIVITAS;

/** Convenio 16: el segundo cargo de un docente. La persona ya se cuenta con su otro legajo. */
export const CONVENIO_SEGUNDO_CARGO = 16;

/**
 * Convenio 5, «pagos pendientes (baja)»: Civitas registra la baja pasando el legajo a este
 * convenio, con fecha de egreso y motivo. El convenio que tenía antes sale del historial
 * (`LEGAJO_JRN`), que empieza en julio de 2025.
 */
export const CONVENIO_BAJA = 5;

/**
 * Convenios que no son altas ni bajas de personal: 16 (segundo cargo docente) y 17 (contratos de
 * locación, que la nómina nunca incluyó).
 */
export const CONVENIOS_SIN_MOVIMIENTOS = [16, 17];

/** Años hacia atrás (desde el 1 de enero) de altas y bajas que se cargan. */
export const ANIOS_DE_MOVIMIENTOS = 3;

export interface InterpretacionCivitas {
  fecha: string;
  agentes: AgenteCorte[];
  movimientos: Movimiento[];
  ultimaLiquidacion: string;
  avisos: Aviso[];
}

type Fila = Record<string, Celda>;

function hoja(libros: Libro[], nombre: NombreHoja): Fila[] {
  const h = libros.flatMap((l) => l.hojas).find((x) => x.nombre === nombre);
  const encabezados = h?.filas[0]?.map((c) => normalizarClave(c).replace(/ /g, "_"));
  const faltan = HOJAS_CIVITAS[nombre].filter((e) => !encabezados?.includes(e));
  if (!h || faltan.length) {
    throw new FuenteIncompatible(`La lectura de Civitas no trajo ${h ? `las columnas ${faltan.join(", ")} de` : "la tabla"} ${nombre}. Avisale a la DIA.`);
  }
  return h.filas.slice(1).map((f) => Object.fromEntries(encabezados!.map((e, i) => [e, f[i] ?? null])));
}

const catalogo = (filas: Fila[]) => new Map(filas.map((f) => [entero(f.CODIGO), texto(f.NOMBRE)] as const).filter(([c]) => c !== null));

/** Primer día del mes anterior al de una fecha AAAA-MM-DD. */
function inicioMesAnterior(fecha: string): string {
  const [a, m] = fecha.split("-").map(Number);
  return m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, "0")}-01`;
}

/** Años entre dos días AAAA-MM-DD, con un decimal. */
function aniosEntre(desde: string, hasta: string): number {
  const ms = Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`);
  return Math.round((ms / (365.25 * 86_400_000)) * 10) / 10;
}

/**
 * Pasa las tablas de Civitas a la nómina del día (`fecha`) y a las altas y bajas de los últimos
 * años. Un agente está en la nómina si:
 *   * no tiene egreso, o el egreso es posterior a `fecha`;
 *   * entró en alguna de las últimas liquidaciones (desde el mes anterior a la última), y
 *   * no es el segundo cargo de un docente que ya está con otro legajo.
 * Con esa regla, la nómina coincide con el export de Civitas del 02/12/2026 (D-010).
 *
 * `conveniosContados`: si viene, las altas y bajas de otros convenios (por ejemplo, el Concejo
 * Deliberante) no se cargan, igual que no se cuentan en la dotación.
 */
export function interpretarCivitas(libros: Libro[], fecha: string, conveniosContados?: ReadonlySet<number>): InterpretacionCivitas {
  const legajos = hoja(libros, "LEGAJOS");
  const convenios = catalogo(hoja(libros, "CONVENIOS"));
  const secretarias = catalogo(hoja(libros, "SECRETARIAS"));
  const lugares = catalogo(hoja(libros, "LUGARES"));
  const motivos = catalogo(hoja(libros, "MOTIVOS_BAJA"));
  const sectores = new Map(
    hoja(libros, "SECTORES")
      .map((f) => [entero(f.CODIGO), { nombre: texto(f.NOMBRE), secretaria: secretarias.get(entero(f.SECRETARIA)) ?? null }] as const)
      .filter(([c]) => c !== null),
  );

  const filas = legajos
    .map((f) => ({
      legajo: entero(f.LEGAJO),
      persona: entero(f.PERSONA),
      convenio: entero(f.CONVENIO),
      regimen: entero(f.REGIMEN),
      sector: entero(f.SECTOR),
      lugar: entero(f.LUGAR),
      categoria: entero(f.CATEGORIA),
      agrupamiento: entero(f.AGRUPAMIENTO),
      antiguedad: entero(f.ANTIGUEDAD),
      ingreso: dia(f.INGRESO),
      egreso: dia(f.EGRESO),
      fin: dia(f.FIN_CONTRATO),
      liquidacion: dia(f.ULTIMA_LIQUIDACION),
      motivo: entero(f.MOTIVO_BAJA),
    }))
    .filter((f): f is typeof f & { legajo: number } => f.legajo !== null && f.legajo > 0);

  const ultimaLiquidacion = filas.reduce<string | null>((m, f) => (f.liquidacion && (!m || f.liquidacion > m) ? f.liquidacion : m), null);
  if (!ultimaLiquidacion) throw new FuenteIncompatible("Civitas no trajo ningún legajo liquidado: no se puede armar la nómina.");
  const umbral = inicioMesAnterior(ultimaLiquidacion);

  const vigentes = filas.filter((f) => (!f.egreso || f.egreso > fecha) && f.liquidacion !== null && f.liquidacion >= umbral);
  const conOtroCargo = new Set(vigentes.filter((f) => f.convenio !== CONVENIO_SEGUNDO_CARGO && f.persona !== null).map((f) => f.persona));
  const enNomina = vigentes.filter((f) => !(f.convenio === CONVENIO_SEGUNDO_CARGO && conOtroCargo.has(f.persona)));

  const sinSector = new Set<number>();
  const agentes: AgenteCorte[] = enNomina.map((f) => {
    const sector = f.sector === null ? undefined : sectores.get(f.sector);
    if (f.sector !== null && !sector) sinSector.add(f.sector);
    const lugar = f.lugar === null ? undefined : sectores.get(f.lugar);
    return {
      legajo: f.legajo,
      convenio_codigo: f.convenio,
      situacion: f.regimen === null ? null : String(f.regimen),
      reparticion_codigo: f.sector,
      reparticion: sector?.nombre ?? null,
      secretaria: sector?.secretaria ?? null,
      lugar_trabajo_codigo: f.lugar,
      reparticion_trabajo: f.lugar === null ? null : (lugares.get(f.lugar) ?? null),
      secretaria_trabajo: lugar?.secretaria ?? null,
      categoria: f.categoria,
      fecha_nacimiento: null,
      edad: null,
      sexo: null,
      antiguedad_anios: f.antiguedad,
      fecha_ingreso: f.ingreso,
      fecha_fin_contrato: f.fin,
      fecha_egreso: f.egreso,
      funcion: null,
      agrupamiento: f.agrupamiento ? String(f.agrupamiento) : null,
      localidad: null,
      tipo_titulo: null,
      nivel_titulo: null,
      titulo: null,
    };
  });

  const desde = `${Number(fecha.slice(0, 4)) - ANIOS_DE_MOVIMIENTOS}-01-01`;
  const enRango = (d: string | null): d is string => d !== null && d >= desde && d <= fecha;
  const anteriores = new Map(
    hoja(libros, "ANTERIOR_A_LA_BAJA")
      .map((f) => [entero(f.LEGAJO), { convenio: entero(f.CONVENIO), sector: entero(f.SECTOR) }] as const)
      .filter(([l]) => l !== null),
  );
  const movimientos: Movimiento[] = [];
  let bajasSinConvenio = 0;
  for (const f of filas) {
    // Un legajo en el convenio 5 es una baja: lleva el convenio y la repartición que tenía antes.
    const deBaja = f.convenio === CONVENIO_BAJA;
    const anterior = deBaja ? anteriores.get(f.legajo) : undefined;
    const convenio = deBaja ? (anterior?.convenio ?? null) : f.convenio;
    const codigoSector = anterior?.sector ?? f.sector;
    if (convenio !== null && (CONVENIOS_SIN_MOVIMIENTOS.includes(convenio) || (conveniosContados && !conveniosContados.has(convenio)))) continue;
    if (deBaja && convenio === null && enRango(f.egreso)) bajasSinConvenio++;
    const sector = codigoSector === null ? undefined : sectores.get(codigoSector);
    const comun = {
      legajo: f.legajo,
      fecha_ingreso: f.ingreso,
      convenio_codigo: convenio,
      convenio: convenio === null ? null : (convenios.get(convenio) ?? null),
      categoria: f.categoria === null ? null : String(f.categoria),
      reparticion_codigo: codigoSector,
      reparticion: sector?.nombre ?? null,
      secretaria: sector?.secretaria ?? null,
      edad: null,
    };
    if (enRango(f.ingreso)) movimientos.push({ tipo: "alta", fecha: f.ingreso, ...comun, motivo: null, motivo_codigo: null, anios_trabajados: null });
    if (enRango(f.egreso)) {
      movimientos.push({
        tipo: "baja",
        fecha: f.egreso,
        ...comun,
        motivo: f.motivo === null ? null : (motivos.get(f.motivo) ?? null),
        motivo_codigo: f.motivo === null ? null : String(f.motivo),
        anios_trabajados: f.ingreso && f.ingreso <= f.egreso ? aniosEntre(f.ingreso, f.egreso) : null,
      });
    }
  }

  const avisos: Aviso[] = [
    {
      clave: "columnas-faltantes",
      mensaje:
        "Civitas no le da al tablero sexo, fecha de nacimiento, localidad, título ni función (están en otra base): esos indicadores quedan vacíos en los cortes de Civitas, y las bajas no tienen edad.",
    },
  ];
  if (bajasSinConvenio) {
    avisos.push({
      clave: "bajas-sin-convenio",
      mensaje: `${bajasSinConvenio === 1 ? "Una baja no tiene" : `${bajasSinConvenio} bajas no tienen`} convenio: Civitas pasa los legajos dados de baja al convenio 5 y su historial del convenio anterior empieza en julio de 2025.`,
    });
  }
  if (sinSector.size) {
    avisos.push({ clave: "sectores-desconocidos", mensaje: `Hay códigos de repartición que no están en la tabla de sectores de Civitas: ${[...sinSector].sort((a, b) => a - b).join(", ")}.` });
  }
  if (!agentes.length) throw new FuenteIncompatible("Con la regla de la nómina no quedó ningún agente: revisá la última liquidación en Civitas.");
  return { fecha, agentes, movimientos, ultimaLiquidacion, avisos };
}

/** Lo que Civitas no tiene y los cortes subidos a mano sí: el último valor conocido de cada legajo. */
export type DatosPersonales = Pick<AgenteCorte, "legajo" | "sexo" | "fecha_nacimiento" | "localidad" | "tipo_titulo" | "nivel_titulo" | "titulo" | "funcion">;

const edadValida = (nacimiento: string | null, fecha: string) => {
  if (!nacimiento) return null;
  const e = edadA(nacimiento, fecha);
  return e >= 14 && e <= 100 ? e : null;
};

/**
 * Completa sexo, fecha de nacimiento, localidad, título y función con el último corte subido a
 * mano en el que aparece cada legajo (`anteriores`, de la base), y calcula la edad a la fecha del
 * corte y de cada alta o baja. No agrega datos: son los que ya guardaron esos cortes (D-004).
 * `ultimoCorte` es la fecha del corte manual más nuevo, para el aviso.
 */
export function completarDatosPersonales(r: InterpretacionCivitas, anteriores: DatosPersonales[], ultimoCorte: string | null): InterpretacionCivitas {
  if (!anteriores.length) return r;
  const porLegajo = new Map(anteriores.map((a) => [a.legajo, a]));
  let sinDatos = 0;
  const agentes = r.agentes.map((a) => {
    const p = porLegajo.get(a.legajo);
    if (!p) {
      sinDatos++;
      return a;
    }
    return {
      ...a,
      sexo: p.sexo,
      fecha_nacimiento: p.fecha_nacimiento,
      edad: edadValida(p.fecha_nacimiento, r.fecha),
      localidad: p.localidad,
      tipo_titulo: p.tipo_titulo,
      nivel_titulo: p.nivel_titulo,
      titulo: p.titulo,
      funcion: p.funcion,
    };
  });
  const movimientos = r.movimientos.map((m) => ({ ...m, edad: edadValida(porLegajo.get(m.legajo)?.fecha_nacimiento ?? null, m.fecha) }));
  const desde = ultimoCorte ? ` (el más nuevo es del ${ultimoCorte.split("-").reverse().join("/")})` : "";
  const avisos = r.avisos.filter((a) => a.clave !== "columnas-faltantes");
  avisos.unshift({
    clave: "datos-del-ultimo-corte",
    mensaje:
      `Civitas no tiene sexo, fecha de nacimiento, localidad, título ni función: salen del último corte subido a mano de cada agente${desde}.` +
      (sinDatos ? ` ${sinDatos === 1 ? "Un agente no estaba" : `${sinDatos.toLocaleString("es-AR")} agentes no estaban`} en ningún corte y queda${sinDatos === 1 ? "" : "n"} sin esos datos.` : ""),
  });
  return { ...r, agentes, movimientos, avisos };
}
