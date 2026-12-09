// Planillas de ejemplo para las fuentes sincronizadas, con los mismos encabezados que las reales
// (relevados del Data Studio) y datos inventados. Traen columnas de nombre, DNI y contacto a
// propósito: los tests comprueban que no se guardan. Puro y determinístico.
import type { Celda } from "./celdas.ts";
import type { FuenteId, Libro } from "./fuentes.ts";

function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Azar = () => number;
const elegir = <T>(r: Azar, items: readonly (readonly [T, number])[]): T => {
  const total = items.reduce((s, [, p]) => s + p, 0);
  let x = r() * total;
  for (const [v, p] of items) if ((x -= p) < 0) return v;
  return items[items.length - 1][0];
};
const entre = (r: Azar, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const dmy = (iso: string) => `${+iso.slice(8, 10)}/${+iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const sumarDias = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
const diaEntre = (r: Azar, desde: string, hasta: string) => sumarDias(desde, Math.floor(r() * ((Date.parse(hasta) - Date.parse(desde)) / 86_400_000)));

const SECRETARIAS = [
  ["SECRETARIA GENERAL", [[242, "DIRECCION DE EDUCACION"], [247, "DIRECCION DE ASISTENCIA PUBLICA"], [331, "DIRECCION DE CAPITAL HUMANO"]]],
  ["SECRETARIA DE GOBIERNO", [[313, "CENTRO DE MONITOREO MUNICIPAL"], [318, "DIRECCION DE DEFENSA CIVIL"]]],
  ["SECRETARIA DE SERVICIOS PUBLICOS", [[711, "DIRECCION DE ESPACIOS VERDES"], [712, "DIRECCION DE LIMPIEZA URBANA"], [714, "DIRECCION DE ARBOLADO"]]],
  ["SECRETARIA DE MOVILIDAD URBANA", [[1731, "DIRECCION ADMINISTRATIVA DE TRANSITO"], [1721, "DIRECCION DE LICENCIA DE CONDUCIR"]]],
  ["SECRETARIA DE OBRAS PUBLICAS", [[511, "DIRECCION DE OBRAS VIALES"], [512, "DIRECCION DE ALUMBRADO Y SEMAF"]]],
  ["SECRETARIA DE ECONOMIA Y HACIENDA", [[411, "CONTADURIA GENERAL"], [416, "DIREC. GRAL DE COMPRAS Y CONTRATACIONES"]]],
] as const;
const PESO_SEC = [34, 14, 13, 11, 9, 5];
const reparticion = (r: Azar) => {
  const [secretaria, reps] = SECRETARIAS[elegir(r, PESO_SEC.map((p, i) => [i, p] as const))];
  const [codigo, nombre] = reps[Math.floor(r() * reps.length)];
  return { secretaria, codigo, nombre };
};
const CONVENIOS = [[1, "PLANTA PERMANENTE", 55], [8, "CONTRATADO", 35], [14, "DOCENTE", 6], [18, "FUNCIONARIO", 4]] as const;
const persona = (n: number) => `AGENTE DE PRUEBA ${n}`;

function altasYBajas(r: Azar, tipo: "alta" | "baja"): Libro {
  const enc = ["Legajo", "Nombre", "Cuil", "Conv.", "CONVENIO", "Categoria", "Cod.", "Repartición", "Secretaría", "EDAD", "Ingreso"];
  const filas: Celda[][] = [tipo === "alta" ? [...enc, "Final"] : [...enc, "Egreso", "CodBaja", "MotivoBaja", "TIEMPO TRABAJADO"]];
  const n = tipo === "alta" ? 403 : 475;
  for (let i = 0; i < n; i++) {
    const rep = reparticion(r);
    const [conv, convenio] = elegir(r, CONVENIOS.map(([c, nom, p]) => [[c, nom] as const, tipo === "alta" && c === 8 ? 75 : p] as const));
    const legajo = tipo === "alta" ? 50_000 + i : 15_000 + i * 11;
    if (tipo === "alta") {
      const ingreso = diaEntre(r, "2025-01-02", "2026-11-30");
      filas.push([legajo, persona(legajo), "20000000000", conv, convenio, entre(r, 10, 18), rep.codigo, rep.nombre, rep.secretaria, entre(r, 20, 52), dmy(ingreso), conv === 8 ? dmy(`${ingreso.slice(0, 4)}-12-31`) : null]);
    } else {
      const [cod, motivo] = elegir(r, [[[1, "JUBILACION"], 46], [[2, "RENUNCIA"], 24], [[3, "FALLECIMIENTO"], 8], [[4, "FIN DE CONTRATO"], 14], [[5, "CESANTIA"], 4], [[6, "BAJA POR INVALIDEZ"], 4]] as const);
      const edad = motivo === "JUBILACION" ? entre(r, 60, 70) : entre(r, 24, 64);
      const anios = motivo === "JUBILACION" ? entre(r, 20, 38) : entre(r, 1, 25);
      const egreso = diaEntre(r, "2025-01-02", "2026-11-30");
      const ingreso = `${+egreso.slice(0, 4) - anios}-${egreso.slice(5)}`;
      filas.push([legajo, persona(legajo), "20000000000", conv, convenio, entre(r, 14, 24), rep.codigo, rep.nombre, rep.secretaria, edad, dmy(ingreso), dmy(egreso), cod, motivo, `${anios} años`]);
    }
  }
  return { titulo: tipo === "alta" ? "ALTAS" : "BAJAS", hojas: [{ nombre: tipo === "alta" ? "ALTAS" : "BAJAS", filas }] };
}

function reubicaciones(r: Azar): Libro {
  const filas: Celda[][] = [
    ["APELLIDO Y NOMBRE", "LEGAJO", "CONVENIO", "SEXO", "EDAD", "ORIGEN", "SECRETARIA ORIGEN", "DESTINO", "SECRETARIA DESTINO", "MOTIVO", "ESTADO", "SOLICITA", "FECHA INICIO", "EXPEDIENTE", "INSTRUMENTO", "FECHA INSTRUMENTO", "OBSERVACION"],
  ];
  for (let i = 0; i < 126; i++) {
    const [o, d] = [reparticion(r), reparticion(r)];
    const inicio = diaEntre(r, "2025-02-01", "2026-11-20");
    const estado = elegir(r, [["FINALIZADA", 60], ["EN TRAMITE", 30], ["RECHAZADA", 10]] as const);
    filas.push([
      persona(i), 20_000 + i * 7, elegir(r, [["PLANTA PERMANENTE", 70], ["CONTRATADO", 30]] as const), elegir(r, [["F", 45], ["M", 55]] as const), entre(r, 24, 63),
      o.nombre, o.secretaria, d.nombre, d.secretaria,
      elegir(r, [["NECESIDAD DE SERVICIO", 40], ["PEDIDO DEL AGENTE", 30], ["SALUD", 15], ["CONFLICTO LABORAL", 15]] as const),
      estado, elegir(r, [["SECRETARIA", 50], ["AGENTE", 35], ["CAPITAL HUMANO", 15]] as const), dmy(inicio),
      `EXP-${1000 + i}/2025`, estado === "FINALIZADA" ? `RES. ${300 + i}` : null, estado === "FINALIZADA" ? dmy(sumarDias(inicio, entre(r, 10, 60))) : null, "texto libre de prueba",
    ]);
  }
  return { titulo: "LISTADO REUBICACION", hojas: [{ nombre: "REUBICACIONES", filas }] };
}

function controles(r: Azar): Libro {
  const filas: Celda[][] = [
    ["FECHA", "DIA", "DIA (TEXTO)", "MES", "HORA", "TURNO", "TIPO", "LUGAR", "COD. REP.", "REPARTICION", "SECRETARIA", "AUDITADOS", "PRESENTES", "AUSENTES", "CUMPLIO HORARIO", "FIN DE SEMANA", "AUDITOR 1", "AUDITOR 2", "B1", "D5", "L14", "K"],
  ];
  const DIAS = ["DOMINGO", "LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO"];
  for (let i = 0; i < 380; i++) {
    const fecha = diaEntre(r, "2024-06-03", "2026-11-30");
    const rep = reparticion(r);
    const auditados = entre(r, 4, 45);
    const tasa = rep.secretaria === "SECRETARIA DE SERVICIOS PUBLICOS" ? 0.16 : 0.08;
    const ausentes = Math.round(auditados * tasa * (0.4 + r() * 1.2));
    const ds = new Date(`${fecha}T12:00:00Z`).getUTCDay();
    filas.push([
      dmy(fecha), +fecha.slice(8), DIAS[ds], +fecha.slice(5, 7), `${entre(r, 6, 22)}:${r() < 0.5 ? "00" : "30"}`,
      elegir(r, [["MAÑANA", 55], ["TARDE", 35], ["NOCHE", 10]] as const), elegir(r, [["PRESENTISMO", 70], ["OPERATIVO", 20], ["SORPRESA", 10]] as const),
      `SEDE ${rep.codigo}`, rep.codigo, rep.nombre, rep.secretaria, auditados, auditados - ausentes, ausentes,
      elegir(r, [["SI", 80], ["NO", 20]] as const), ds === 0 || ds === 6 ? "SI" : "NO", "AUDITOR DE PRUEBA", null,
      entre(r, 0, 2) || null, entre(r, 0, 1) || null, ausentes > 3 ? entre(r, 0, 2) || null : null, null,
    ]);
  }
  return { titulo: "INDICADORES AUDITORIAS", hojas: [{ nombre: "Hoja1", filas }] };
}

function licencias(r: Azar, titulo: string, desde: string, hasta: string, n: number, semillaAfiliado: number): Libro {
  const filas: Celda[][] = [
    ["Apellido Y Nombre", "N° de Afiliado", "Rep.", "Cod. Novedad", "Denominación", "Descripción", "Fecha Parte", "Fecha Desde", "Fecha Hasta", "Dia Desde", "Dias Laborables", "Cant. Hs.", "Observaciones"],
  ];
  const TIPOS: (readonly [readonly [number, string], number])[] = [[[101, "ENFERMEDAD DE CORTO TRATAMIENTO"], 62], [[102, "ENFERMEDAD DE LARGO TRATAMIENTO"], 9], [[103, "ATENCION DE FAMILIAR ENFERMO"], 17], [[104, "ACCIDENTE DE TRABAJO"], 7], [[105, "MATERNIDAD"], 5]];
  for (let i = 0; i < n; i++) {
    const [cod, tipo] = elegir(r, TIPOS);
    const inicio = diaEntre(r, desde, hasta);
    const dias = cod === 102 || cod === 105 ? entre(r, 20, 90) : entre(r, 1, 7);
    filas.push([
      persona(i), `AF-${semillaAfiliado + i}`, reparticion(r).nombre, cod, tipo, "diagnóstico de prueba que no se guarda",
      dmy(sumarDias(inicio, -1)), dmy(inicio), dmy(sumarDias(inicio, dias - 1)), +inicio.slice(8), Math.max(1, Math.round(dias * 0.7)), null, null,
    ]);
  }
  return { titulo, hojas: [{ nombre: "DataBase", filas }] };
}

function evaluaciones(r: Azar): Libro {
  const COMPETENCIAS = [
    "COMUNICACION EFECTIVA", "CONOCIMIENTO TECNICO EN FUNCION DE LAS TAREAS", "DESEMPEÑO EN TRABAJO BAJO PRESIÓN", "INICIATIVA Y AUTONOMIA",
    "ORDENAMIENTO DE LAS TAREAS", "RESOLUCION DE PROBLEMAS", "RESPONSABILIDAD AMBIENTAL", "RESPONSABILIDAD EN EL LOGRO DE LAS TAREAS",
  ];
  const PERIODOS = [["DIC-24", 1020], ["JUN-25", 1080], ["DIC-25", 1130], ["JUN-26", 1160]] as const;
  const historico: Celda[][] = [["LEGAJO", "APELLIDO Y NOMBRE", "PERIODO", "SECRETARIA", "REPARTICION", "EVALUADO", "PUNTAJE", "NOTA", "FUE RECONTRATADO"]];
  const ultimo: Celda[][] = [["COD", "LEGAJO", "APELLIDO Y NOMBRE", "CONVENIO", "REPARTICION", "FUNCION", "PERIODO", ...COMPETENCIAS, "PUNTAJE", "NOTA", "FALTAS CON AVISO", "FALTAS SIN AVISO", "LLEGADAS TARDE", "ABANDONO DE TRABAJO", "DISCAPACIDAD", "CERTIFICADO DE ANTECEDENTES PENALES", "FUE RECONTRATADO", "OBSERVACION C.A.P. DICIEMBRE 2025"]];
  PERIODOS.forEach(([periodo, n], p) => {
    for (let i = 0; i < n; i++) {
      const legajo = 40_000 + i;
      const rep = reparticion(r);
      const evaluado = r() < 0.93;
      const notas = COMPETENCIAS.map(() => Math.min(5, Math.max(1, Math.round(2.6 + p * 0.12 + (r() - 0.4) * 3))));
      const puntaje = evaluado ? Math.round((notas.reduce((s, x) => s + x, 0) / (COMPETENCIAS.length * 5)) * 100) : null;
      const nota = puntaje === null ? null : puntaje >= 85 ? "EXPERTO" : puntaje >= 70 ? "AVANZADO" : puntaje >= 50 ? "INTERMEDIO" : "BASICO";
      const recontratado = puntaje === null ? null : puntaje >= 55 || r() < 0.3 ? "SI" : "NO";
      historico.push([legajo, persona(legajo), periodo, rep.secretaria, rep.nombre, evaluado ? "SI" : "NO", puntaje, nota, recontratado]);
      if (p === PERIODOS.length - 1)
        ultimo.push([i + 1, legajo, persona(legajo), "CONTRATADO", rep.nombre, elegir(r, [["ADMINISTRATIVO", 50], ["OPERARIO", 35], ["TECNICO", 15]] as const), periodo, ...(evaluado ? notas : notas.map(() => null)), puntaje, nota, entre(r, 0, 6), entre(r, 0, 2), entre(r, 0, 9), "NO", "NO", "SI", recontratado, null]);
    }
  });
  return { titulo: "INFORME CONTRATADOS", hojas: [{ nombre: "HISTORICO_EVALUACIONES", filas: historico }, { nombre: "06/2026", filas: ultimo }] };
}

function seleccion(r: Azar, titulo: string, n: number, viales: boolean): Libro {
  const enc = ["Marca temporal", "Dirección de correo electrónico", "APELLIDO Y NOMBRE", "DNI", "FECHA DE NACIMIENTO", "EDAD", "SEXO", "LOCALIDAD", "NIVEL EDUCATIVO", "TITULO OBTENIDO / A OBTENER", "TELEFONO 1", "TELEFONO 2", "MAIL", "MAIL CORREGIDO", ...(viales ? ["CONOCIMIENTOS EN SEGURIDAD VIAL"] : []), "ADJUNTAR ARCHIVO", "CONTESTADO", "APLICA", "ENTREVISTADO", "FECHA ENT", "HORARIO ENT", "COMUNICACION", "PRESENTACION", "PROMEDIO", "TENTATIVO", "PASAN", "OBSERVACION"];
  const todas: Celda[][] = [enc];
  for (let i = 0; i < n; i++) {
    const contestado = r() < 0.51;
    const aplica = contestado && r() < 0.42;
    const entrevistado = aplica && r() < 0.85;
    const promedio = entrevistado ? Math.round((5 + r() * 5) * 10) / 10 : null;
    const tentativo = entrevistado && (promedio ?? 0) >= 7;
    const pasan = tentativo && r() < 0.6;
    todas.push([
      dmy(diaEntre(r, "2025-11-01", "2025-12-10")), `postulante${i}@ejemplo.test`, `POSTULANTE DE PRUEBA ${i}`, "00000000", null, entre(r, 18, 45),
      elegir(r, [["MASCULINO", 58], ["FEMENINO", 42]] as const), elegir(r, [["SAN MIGUEL DE TUCUMAN", 60], ["YERBA BUENA", 12], ["BANDA DEL RIO SALI", 10], ["TAFI VIEJO", 8], ["LAS TALITAS", 10]] as const),
      elegir(r, [["SECUNDARIO COMPLETO", 55], ["TERCIARIO", 20], ["UNIVERSITARIO", 15], ["SECUNDARIO INCOMPLETO", 10]] as const), null, "3810000000", null, null, null,
      ...(viales ? [elegir(r, [["SI", 40], ["NO", 60]] as const)] : []), "https://cv.ejemplo.test",
      contestado ? "SI" : "NO", aplica ? "SI" : "NO", entrevistado ? "SI" : "NO", null, null, promedio, promedio, promedio, tentativo ? "SI" : null, pasan ? "SI" : null, null,
    ]);
  }
  const tentativos = [enc, ...todas.slice(1).filter((f) => f[enc.indexOf("TENTATIVO")] === "SI")];
  return { titulo, hojas: [{ nombre: "PARA INFORME", filas: todas }, { nombre: "TENTATIVOS", filas: tentativos }] };
}

function censo(r: Azar): Libro {
  const enc = [
    "SEXO", "FECHA DE NACIMIENTO", "EDAD", "ESTADO CIVIL", "NACIONALIDAD", "DOMICILIO LEGAL", "DOMICILIO REAL", "MUNICIPIO DONDE POSEE DOMICILIO EN EL DOCUMENTO",
    "MUNICIPIO DONDE POSEE DOMICILIO REAL", "NIVEL EDUCATIVO", "TITULO", "INSTITUCION", "AÑO DE OBTENCION", "DISCAPACIDAD", "MODALIDAD DE CONTRATACION",
    "REPARTICION DE DEPENDENCIA PRESUPUESTARIA", "REPARTICION DE PRESTACION DE SERVICIOS", "OFICINA O DEPARTAMENTO", "PUESTO DE TRABAJO",
    "¿EN QUE HORARIO CUMPLE TAREAS EN EL MUNICIPIO?", "¿TIENE OTRO TRABAJO FUERA DEL MUNICIPIO?, ¿EN CASO DE TENERLO, QUE TIPO DE TRABAJO ES?", "¿ESTE TRABAJO, EN QUE HORARIO LO REALIZA?",
  ];
  const filas: Celda[][] = [enc];
  for (let i = 0; i < 1500; i++) {
    const edad = Math.min(72, Math.max(19, Math.round(51 + (r() - 0.5) * 34)));
    filas.push([
      elegir(r, [["MASCULINO", 58], ["FEMENINO", 42]] as const), null, edad, elegir(r, [["CASADO/A", 45], ["SOLTERO/A", 35], ["DIVORCIADO/A", 12], ["VIUDO/A", 8]] as const), "ARGENTINA",
      "calle de prueba 123", "calle de prueba 123", "SAN MIGUEL DE TUCUMAN",
      elegir(r, [["SAN MIGUEL DE TUCUMAN", 62], ["YERBA BUENA", 10], ["BANDA DEL RIO SALI", 9], ["TAFI VIEJO", 7], ["LAS TALITAS", 7], ["LULES", 5]] as const),
      elegir(r, [["SECUNDARIO COMPLETO", 42], ["PRIMARIO COMPLETO", 14], ["TERCIARIO", 16], ["UNIVERSITARIO", 18], ["SECUNDARIO INCOMPLETO", 10]] as const), null, null, null,
      r() < 0.04 ? "MOTRIZ (dato de prueba que no se guarda)" : "NO",
      elegir(r, [["PLANTA PERMANENTE", 62], ["CONTRATADO", 30], ["OTRA", 8]] as const), null, reparticion(r).nombre, null, null,
      elegir(r, [["MAÑANA", 64], ["TARDE", 18], ["ROTATIVO", 12], ["NOCHE", 6]] as const), r() < 0.22 ? "SI, COMERCIO" : "NO", null,
    ]);
  }
  return { titulo: "CENSO MUNICIPAL TUCUMAN 2024", hojas: [{ nombre: "Hoja1", filas }, { nombre: "Sheet1", filas: filas.slice(0, 200) }] };
}

/** Planillas de ejemplo de una fuente. Las de licencias y selección son dos, como en la realidad. */
export function librosEjemplo(fuente: FuenteId): Libro[] {
  // Civitas no tiene planillas de ejemplo: un corte inventado se mezclaría con los reales.
  if (fuente === "civitas") return [];
  const r = azar(2026 + fuente.length * 97);
  switch (fuente) {
    case "altas":
      return [altasYBajas(r, "alta")];
    case "bajas":
      return [altasYBajas(r, "baja")];
    case "reubicaciones":
      return [reubicaciones(r)];
    case "controles":
      return [controles(r)];
    case "licencias":
      return [
        licencias(r, "DB_Junio_Julio_Agosto_2025_V1.3", "2025-06-01", "2025-08-31", 900, 1000),
        licencias(azar(1), "DB_Septiembre_Noviembre_2026", "2026-09-01", "2026-11-30", 950, 5000),
      ];
    case "evaluaciones":
      return [evaluaciones(r)];
    case "seleccion":
      return [
        seleccion(r, "RELEVAMIENTO DE CURRICULUM- REPUESTAS Y PROG DE ENTREVISTAS", 1200, true),
        seleccion(r, "ENTREVISTAS EN D.C.H.", 260, false),
      ];
    case "censo":
      return [censo(r)];
  }
}
