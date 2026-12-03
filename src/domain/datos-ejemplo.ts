// Planilla de ejemplo con datos inventados, con la misma forma que «BASE DE DATOS-TABLERO»:
// hojas de corte con fecha, CANTIDAD AGENTES y POR SECRETARIA. Sirve para desarrollar, para los
// tests y para mostrar el tablero sin datos reales. Ninguna fila es una persona real.
import type { Celda } from "./celdas.ts";

export interface Hoja {
  nombre: string;
  filas: Celda[][];
}

/** Generador pseudoaleatorio con semilla (mulberry32): mismos datos en cada corrida. */
function generador(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Azar = () => number;
const elegir = <T,>(azar: Azar, opciones: readonly (readonly [T, number])[]): T => {
  const total = opciones.reduce((s, [, p]) => s + p, 0);
  let x = azar() * total;
  for (const [v, p] of opciones) if ((x -= p) < 0) return v;
  return opciones[opciones.length - 1][0];
};
const normal = (azar: Azar, media: number, desvio: number) =>
  media + desvio * Math.sqrt(-2 * Math.log(azar() || 1e-9)) * Math.cos(2 * Math.PI * azar());

// Secretarías (código, nombre, peso) y sus reparticiones (código, nombre, peso).
const ESTRUCTURA = [
  [210, "SECRETARIA GENERAL", [[242, "DIRECCION DE EDUCACION", 340], [247, "DIRECCION DE ASISTENCIA PUBLICA", 255], [241, "DIRECCION DE SALUD", 165], [211, "DIRECCION GENERAL DE INTENDENCIA", 195], [250, "DIRECCION DE CAPITAL HUMANO", 120], [212, "DIRECCION DE INTELIGENCIA ARTIFICIAL", 30], [244, "DIRECCION DE ADULTO MAYOR", 90], [243, "DIRECCION DE NIÑEZ Y JUVENTUD", 85], [213, "DIRECCION DE CEREMONIAL", 40]]],
  [310, "SECRETARIA DE GOBIERNO", [[310, "SECRETARIA DE GOBIERNO", 90], [311, "CENTRO DE MONITOREO MUNICIPAL", 120], [312, "PATRULLA DE PROTECCION CIUDADANA", 210], [313, "DIRECCION DE CEMENTERIOS", 150]]],
  [410, "SECRETARIA DE ECONOMIA Y HACIENDA", [[410, "CONTADURIA GENERAL", 110], [411, "DIRECCION DE COMPRAS", 60], [412, "TESORERIA GENERAL", 47]]],
  [510, "SECRETARIA DE OBRAS PUBLICAS", [[511, "DIRECCION DE OBRAS VIALES", 190], [512, "DIRECCION DE ARQUITECTURA", 120], [513, "DIRECCION DE ALUMBRADO PUBLICO", 152]]],
  [610, "FISCALIA MUNICIPAL", [[610, "FISCALIA MUNICIPAL", 67]]],
  [710, "SECRETARIA DE SERVICIOS PUBLICOS", [[711, "DIRECCION DE ESPACIOS VERDES", 222], [712, "DIRECCION DE LIMPIEZA URBANA", 260], [713, "DIRECCION DE ARBOLADO", 163]]],
  [1310, "SECRETARIA DE INGRESOS MUNICIPALES", [[1313, "DIRECCION DE INGRESOS MUNICIPALES", 188], [1314, "DIRECCION DE CATASTRO", 31]]],
  [1410, "SECRETARIA DE INNOVACION TECNOLOGICA", [[1410, "SECRETARIA DE INNOVACION TECNOLOGICA", 30]]],
  [1510, "SECRETARIA DE AMBIENTE Y DESARROLLO SUST", [[1511, "DIRECCION DE AMBIENTE", 120], [1512, "DIRECCION DE POBLACION ANIMAL", 81]]],
  [1610, "SECRETARIA DE ATENCION AL CIUDADANO", [[1610, "SECRETARIA DE ATENCION AL CIUDADANO", 127]]],
  [1710, "SECRETARIA DE MOVILIDAD URBANA", [[1732, "DIRECCION OPERATIVA DE TRANSITO", 196], [1711, "DIRECCION GENERAL DE TRANSITO", 230], [1712, "DIRECCION DE TRANSPORTE", 136]]],
  [1810, "SECRETARIA DE CULTURA", [[1811, "DIRECCION GENERAL DE MUSEOS Y TEATROS", 150], [1812, "DIRECCION DE DEPORTES Y RECREACION", 186]]],
] as const;

const REPARTICIONES = ESTRUCTURA.flatMap(([, secretaria, reps]) =>
  reps.map(([codigo, nombre, peso]) => [{ codigo, nombre, secretaria }, peso] as const),
);
const CONVENIOS = [[1, 2370], [2, 250], [3, 100], [4, 50], [6, 900], [7, 200], [8, 120], [14, 150], [16, 124], [18, 204], [19, 64], [5, 12], [11, 5]] as const;
const NOMBRE_CONVENIO: Record<number, string> = {
  1: "PLANTA PERMANENTE", 2: "PLANTA PERMANENTE", 3: "PLANTA PERMANENTE", 4: "PLANTA PERMANENTE", 5: "PROCESO DE BAJA", 6: "CONTRATADO",
  7: "CONTRATADO", 8: "CONTRATADO", 11: "PROCESO DE BAJA", 14: "DOCENTE", 16: "DOCENTE", 18: "FUNCIONARIO", 19: "GABINETE",
};
const GRUPO: Record<number, string | null> = { ...NOMBRE_CONVENIO, 5: null, 11: null };
const NIVELES = [
  ["NO TRAMITADO", "NO PRESENTADO", 1586],
  ["SECUNDARIO", "BACHILLER", 600], ["SECUNDARIO", "PERITO MERCANTIL", 480], ["SECUNDARIO", "POLIMODAL MOD HUMANIDADES", 457],
  ["UNIVERSITARIO", "ABOGADO", 170], ["UNIVERSITARIO", "CONTADOR PUBLICO NACIONAL", 120], ["UNIVERSITARIO", "LIC. EN TRABAJO SOCIAL", 90],
  ["UNIVERSITARIO", "INGENIERO CIVIL", 60], ["UNIVERSITARIO", "ARQUITECTO", 70], ["UNIVERSITARIO", "LIC. EN COMUNICACION SOCIAL", 80], ["UNIVERSITARIO", "MEDICO", 146],
  ["TERCIARIO", "PROFESOR DE NIVEL INICIAL", 120], ["TERCIARIO", "TECNICO SUPERIOR EN ADMINISTRACION PUBLICA", 110], ["TERCIARIO", "ENFERMERO", 90],
  ["TITULO DE IDONEIDAD", "AUXILIAR DE ENFERMERIA", 45], ["CURSO DE CAPACITACION", "OPERADOR DE PC", 40], ["POST PRIMARIO", "PERITO EN CORTE Y CONFECCION", 25], ["PRIMARIO", "PRIMARIO COMPLETO", 20],
] as const;
const FUNCIONES = [
  ["NO DECLARADA", 3670], ["DIRECTOR", 59], ["OBRERO", 55], ["COORDINADOR", 50], ["AUDITOR TECNICO FISCAL", 47], ["ADMINISTRATIVO", 44],
  ["JEFE DE SECCION", 43], ["HABILITADO", 38], ["DOCENTE", 37], ["INSPECTOR", 35], ["CHOFER", 33], ["ASESOR LEGAL", 30], ["JEFE DE DEPARTAMENTO", 28],
  ["ENFERMERO", 26], ["MAESTRANZA", 25], ["SERENO", 22], ["TECNICO", 20], ["SUBDIRECTOR", 18],
] as const;
const LOCALIDADES = [
  ["San Miguel de Tucuman", 2605], ["NO DECLARADA", 1232], ["YERBA BUENA", 210], ["TAFI VIEJO", 150], ["LAS TALITAS", 120],
  ["CRUZ ALTA", 70], ["Alderetes", 60], ["BANDA DEL RIO SALI", 55], ["LULES", 30], ["FAMAILLA", 12],
] as const;

interface Persona {
  legajo: number;
  conv: number;
  rep: (typeof REPARTICIONES)[number][0];
  categ: number;
  nacimiento: string;
  sexo: string;
  ingreso: string;
  finContrato: string | null;
  funcion: string;
  localidad: string;
  nivel: string;
  titulo: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const sumarDias = (f: string, dias: number) => iso(new Date(Date.parse(`${f}T00:00:00Z`) + dias * 86_400_000));
const dmy = (f: string | null) => (f ? `${+f.slice(8, 10)}/${+f.slice(5, 7)}/${f.slice(0, 4)}` : null);

function crearPersona(azar: Azar, legajo: number, fecha: string, nueva: boolean): Persona {
  const conv = nueva ? elegir(azar, [[6, 70], [7, 15], [16, 10], [19, 5]]) : elegir(azar, CONVENIOS);
  const edad = Math.round(Math.min(72, Math.max(19, normal(azar, nueva ? 36 : 49, nueva ? 8 : 10.5))));
  const anioIngreso = nueva ? +fecha.slice(0, 4) : Math.max(+fecha.slice(0, 4) - edad + 19, Math.round(+fecha.slice(0, 4) - azar() * 30));
  const [nivel, titulo] = elegir(azar, NIVELES.map(([n, t, p]) => [[n, t], p] as const));
  const contratado = GRUPO[conv] === "CONTRATADO";
  return {
    legajo,
    conv,
    rep: elegir(azar, REPARTICIONES),
    categ: Math.round(Math.min(24, Math.max(10, normal(azar, contratado ? 18 : 20, 2.5)))),
    nacimiento: sumarDias(`${+fecha.slice(0, 4) - edad}-01-01`, Math.floor(azar() * 364)),
    sexo: azar() < 0.59 ? "MASCULINO" : "FEMENINO",
    ingreso: nueva ? fecha : `${anioIngreso}-${String(1 + Math.floor(azar() * 12)).padStart(2, "0")}-01`,
    finContrato: contratado ? `${fecha.slice(0, 4)}-12-31` : null,
    funcion: elegir(azar, FUNCIONES),
    localidad: elegir(azar, LOCALIDADES),
    nivel,
    titulo,
  };
}

const ENCABEZADOS = [
  "Conv", "CONVENIO", "Sit Laboral", "Repart", "REPARTICION DE DEPENDENCIA", "SECRETARIA DEPENDENCIA", "LugarTrab", "LUGAR DE TRABAJO",
  "SECRETARIA DE TRABAJO", "Legajo", "Apellido y Nombre", "Categ", "Descripcion", "Subr", "Antig_a", "Antig_m", "Asig Titulo", "CUIL",
  "Fecha Nac", "EDAD", "Sexo", "Fecha Inicio", "Fecha Ult Alta", "Fecha Ingreso", "Fecha Fin Contrato", "Fecha Egreso", "Funcion",
  "Agrupamiento", "Area", "Calle", "Numero", "Localidad", "Telefono", "FUNCION", "TIPO DE TITULO", "NIVEL TITULO", "TITULO",
];

function filaPersona(p: Persona, fecha: string): Celda[] {
  const edad = +fecha.slice(0, 4) - +p.nacimiento.slice(0, 4) - (fecha.slice(5) < p.nacimiento.slice(5) ? 1 : 0);
  const antig = Math.max(0, +fecha.slice(0, 4) - +p.ingreso.slice(0, 4));
  return [
    p.conv, NOMBRE_CONVENIO[p.conv], 2, p.rep.codigo, p.rep.nombre, p.rep.secretaria, p.rep.codigo, p.rep.nombre, p.rep.secretaria,
    p.legajo, `AGENTE DE PRUEBA ${p.legajo}`, p.categ, `CATEGORIA ${p.categ}`, null, antig, 0, p.nivel === "UNIVERSITARIO" ? 1 : 5,
    "00000000000", dmy(p.nacimiento), edad, p.sexo, null, null, dmy(p.ingreso), dmy(p.finContrato), null, null, null, 2,
    "CALLE DE PRUEBA", "0", p.localidad, "0000000000", p.funcion, p.nivel === "NO TRAMITADO" ? "NO DECLARADA" : "2", p.nivel, p.titulo,
  ];
}

/** Fechas de los cortes de ejemplo (como las hojas de la planilla, de mayo a diciembre de 2026). */
export const FECHAS_EJEMPLO = ["2026-05-07", "2026-05-29", "2026-07-17", "2026-08-20", "2026-09-03", "2026-09-25", "2026-10-28", "2026-11-27", "2026-12-02"];

export function generarPlanillaEjemplo({ fechas = FECHAS_EJEMPLO, semilla = 2026, agentes = 4570 } = {}): Hoja[] {
  const azar = generador(semilla);
  let proximo = 49_700;
  let personas = Array.from({ length: agentes }, (_, i) => crearPersona(azar, 17_000 + i * 7, fechas[0], false));
  const cortes: Hoja[] = [];
  // Cuántos hay en el primer corte, por grupo y por secretaría: los históricos terminan ahí.
  const alInicio = { grupo: new Map<string, number>(), secretaria: new Map<string, number>() };
  const sumar = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  fechas.forEach((fecha, n) => {
    if (n > 0) {
      // Bajas (más entre los mayores y los que estaban en proceso de baja), pases a proceso de baja y altas.
      personas = personas.filter((p) => {
        const edad = +fecha.slice(0, 4) - +p.nacimiento.slice(0, 4);
        return azar() > (GRUPO[p.conv] === null ? 0.5 : edad > 64 ? 0.04 : 0.003);
      });
      for (const p of personas) if (p.conv === 6 && azar() < 0.002) p.conv = 5;
      const altas = Math.round(10 + azar() * 25);
      for (let i = 0; i < altas; i++) personas.push(crearPersona(azar, proximo++, fecha, true));
    }
    if (n === 0)
      for (const p of personas) {
        const g = GRUPO[p.conv];
        if (g) sumar(alInicio.grupo, g);
        sumar(alInicio.secretaria, p.rep.secretaria);
      }
    const [a, m, d] = fecha.split("-");
    cortes.push({ nombre: `${d}-${m}-${a}`, filas: [ENCABEZADOS, ...personas.map((p) => filaPersona(p, fecha))] });
  });

  // Históricos: totales mensuales desde 2023 hasta antes del primer corte, como en la planilla
  // (fechas escritas mes/día/año). Por secretaría, recién desde 2025.
  const meses: string[] = [];
  for (let f = "2023-01-15"; f < fechas[0]; f = sumarDias(f, 30)) meses.push(f);
  const grupos = ["PLANTA PERMANENTE", "CONTRATADO", "DOCENTE", "FUNCIONARIO", "GABINETE", "TEMPORARIO"];
  const mdy = (f: string) => `${+f.slice(5, 7)}/${+f.slice(8, 10)}/${f.slice(0, 4)}`;
  // Antes había más agentes (un 12 % más en 2023) y los temporarios se fueron extinguiendo.
  const hacia = (final: number, k: number, n: number, extra: number) => Math.max(0, Math.round(final * (1 + extra * (1 - (k + 1) / n)) + (azar() - 0.5) * 8));
  const porGrupo = grupos.map((g) => [
    g,
    ...meses.map((_, k) => (g === "TEMPORARIO" ? Math.round(300 * (1 - (k + 1) / meses.length)) : hacia(alInicio.grupo.get(g) ?? 0, k, meses.length, 0.12))),
  ]);
  const total = (col: number, tabla: Celda[][]) => tabla.reduce((s, f) => s + Number(f[col]), 0);
  const cantidad: Celda[][] = [["CONVENIO", ...meses.map(mdy)], ...porGrupo];
  cantidad.push(["TOTAL", ...meses.map((_, k) => total(k + 1, porGrupo))]);

  const mesesSec = meses.filter((f) => f >= "2025-02-01");
  const filasSec = ESTRUCTURA.map(([, nombre]) => [nombre, ...mesesSec.map((_, k) => hacia(alInicio.secretaria.get(nombre) ?? 0, k, mesesSec.length, 0.04))]);
  const porSecretaria: Celda[][] = [["SECRETARIA DEPENDENCIA", ...mesesSec.map(mdy)], ...filasSec];
  porSecretaria.push(["TOTAL", ...mesesSec.map((_, k) => total(k + 1, filasSec))]);

  return [
    { nombre: "CANTIDAD AGENTES", filas: cantidad },
    { nombre: "POR SECRETARIA", filas: porSecretaria },
    { nombre: "GUIAS", filas: [["CONVENIO", "", "REPARTICIONES"]] },
    ...cortes,
    { nombre: "MODELO", filas: [ENCABEZADOS] },
  ];
}
