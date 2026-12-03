import { describe, expect, it } from "vitest";
import { dia, edadA, entero, normalizarClave, texto, type Celda } from "./celdas";
import { ErrorImportacion, esHojaDeCorte, fechaDeNombreHoja, interpretarCorte } from "./corte";
import { generarPlanillaEjemplo } from "./datos-ejemplo";
import { combinarSeries, totalesPorFecha } from "./dotacion";
import { dimensionDeHoja, interpretarSerieAncha } from "./historico";
import { nombrePropio } from "./nombres";

describe("celdas", () => {
  it("normaliza encabezados", () => {
    expect(normalizarClave("  Fecha Nac ")).toBe("FECHA NAC");
    expect(normalizarClave("Antig_a")).toBe("ANTIG A");
    expect(normalizarClave("REPARTICIÓN de dependencia")).toBe("REPARTICION DE DEPENDENCIA");
  });

  it("trata los errores de fórmula y los vacíos como sin dato", () => {
    expect(texto("#N/A")).toBeNull();
    expect(texto("  null ")).toBeNull();
    expect(texto(" San Miguel  de Tucuman ")).toBe("SAN MIGUEL DE TUCUMAN");
  });

  it("lee enteros escritos de varias formas", () => {
    expect(entero("22")).toBe(22);
    expect(entero("22.0")).toBe(22);
    expect(entero(22.7)).toBe(22);
    expect(entero("veinte")).toBeNull();
  });

  it("lee fechas día/mes por defecto y mes/día en los encabezados viejos", () => {
    expect(dia("26/11/1969")).toBe("1969-11-26");
    expect(dia("3/10/2023")).toBe("2023-10-03");
    expect(dia("8/29/2025", { mesPrimero: true })).toBe("2025-08-29");
    expect(dia("9/3/2025", { mesPrimero: true })).toBe("2025-09-03");
    // Si una parte pasa de 12, solo hay una lectura posible.
    expect(dia("8/29/2025")).toBe("2025-08-29");
    expect(dia(new Date(Date.UTC(2026, 11, 2)))).toBe("2026-12-02");
    expect(dia(46000)).toBe("2025-12-09");
    expect(dia("31/02/2026")).toBeNull();
  });

  it("calcula la edad a una fecha", () => {
    expect(edadA("1969-11-26", "2026-11-25")).toBe(56);
    expect(edadA("1969-11-26", "2026-11-26")).toBe(57);
  });
});

describe("corte", () => {
  const encabezados = ["Conv", "CONVENIO", "Repart", "REPARTICION DE DEPENDENCIA", "SECRETARIA DEPENDENCIA", "Legajo", "Apellido y Nombre", "CUIL", "Fecha Nac", "EDAD", "Sexo", "Funcion", "Localidad", "FUNCION", "NIVEL TITULO"];

  it("interpreta las columnas de la planilla y no guarda datos personales", () => {
    const { agentes, avisos } = interpretarCorte(
      [
        ["Reporte de nómina"],
        encabezados,
        [1, "PLANTA PERMANENTE", 242, "DIRECCION DE EDUCACION", "SECRETARIA GENERAL", 19840, "PEREZ JUAN", "20123456789", "26/11/1969", 57, "MASCULINO", 513030, "San Miguel de Tucuman", "DIRECTOR", "SECUNDARIO"],
      ],
      "2026-12-02",
    );
    expect(agentes).toHaveLength(1);
    expect(agentes[0]).toMatchObject({
      legajo: 19840,
      convenio_codigo: 1,
      reparticion_codigo: 242,
      secretaria: "SECRETARIA GENERAL",
      edad: 57,
      sexo: "MASCULINO",
      funcion: "DIRECTOR",
      localidad: "SAN MIGUEL DE TUCUMAN",
    });
    expect(JSON.stringify(agentes)).not.toContain("PEREZ");
    expect(JSON.stringify(agentes)).not.toContain("20123456789");
    // Faltan categoría y título: se avisa, no se frena.
    expect(avisos.map((a) => a.clave)).toEqual(["columnas-faltantes"]);
  });

  it("saltea filas sin legajo y legajos repetidos, y lo avisa", () => {
    const fila = (legajo: Celda): Celda[] => [1, "", 242, "", "", legajo, "", "", "", 40, "F", "", "", "", ""];
    const { agentes, avisos } = interpretarCorte([encabezados, fila(10), fila(10), fila(""), fila(11)], "2026-12-02");
    expect(agentes.map((a) => a.legajo)).toEqual([10, 11]);
    expect(agentes[0].sexo).toBe("FEMENINO");
    expect(avisos.map((a) => a.clave)).toEqual(expect.arrayContaining(["sin-legajo", "legajos-repetidos"]));
  });

  it("rechaza una hoja sin Legajo o sin Conv", () => {
    expect(() => interpretarCorte([["Nombre", "DNI"], ["A", 1]], "2026-12-02")).toThrow(ErrorImportacion);
    expect(() => interpretarCorte([["Legajo", "Nombre"], [1, "A"]], "2026-12-02")).toThrow(/Conv/);
  });

  it("saca la fecha del nombre de la hoja", () => {
    expect(fechaDeNombreHoja("02-12-2026")).toBe("2026-12-02");
    expect(fechaDeNombreHoja("25-11")).toBeNull();
    expect(fechaDeNombreHoja("25-11", 2025)).toBe("2025-11-25");
    expect(fechaDeNombreHoja("MODELO")).toBeNull();
  });
});

describe("series históricas", () => {
  it("pasa la tabla ancha a puntos y corta en TOTAL", () => {
    const puntos = interpretarSerieAncha(
      [
        ["CONVENIO", "8/29/2025", "8/30/2025"],
        ["PLANTA PERMANENTE", 3091, 3090],
        ["CONTRATADO", "1170", 1173],
        ["TOTAL", 4261, 4263],
        ["OTRA COSA", 1, 1],
      ],
      "convenio",
    );
    expect(puntos).toHaveLength(4);
    expect(puntos[0]).toEqual({ fecha: "2025-08-29", dimension: "convenio", categoria: "PLANTA PERMANENTE", cantidad: 3091 });
    expect(dimensionDeHoja("Cantidad agentes")).toBe("convenio");
    expect(dimensionDeHoja("P/HISTORIAL CANT. AGENTES")).toBeNull();
  });

  it("combina cortes e históricos: en una fecha con corte manda el corte", () => {
    const r = combinarSeries(
      [{ fecha: "2026-01-01", categoria: "A", cantidad: 10 }],
      [
        { fecha: "2025-12-01", categoria: "A", cantidad: 8 },
        { fecha: "2026-01-01", categoria: "A", cantidad: 99 },
      ],
    );
    expect(r.map((p) => p.cantidad)).toEqual([8, 10]);
    expect(totalesPorFecha([...r, { fecha: "2026-01-01", categoria: "B", cantidad: 5 }]).map((p) => p.cantidad)).toEqual([8, 15]);
  });
});

describe("datos de ejemplo", () => {
  it("tienen la forma de la planilla y son siempre iguales", () => {
    const hojas = generarPlanillaEjemplo({ fechas: ["2026-05-07", "2026-06-01"], agentes: 200 });
    expect(hojas.map((h) => h.nombre)).toEqual(["CANTIDAD AGENTES", "POR SECRETARIA", "GUIAS", "07-05-2026", "01-06-2026", "MODELO"]);
    expect(esHojaDeCorte(hojas[3].filas)).toBe(true);
    const { agentes } = interpretarCorte(hojas[3].filas, "2026-05-07");
    expect(agentes).toHaveLength(200);
    expect(generarPlanillaEjemplo({ fechas: ["2026-05-07"], agentes: 50 })[3]).toEqual(generarPlanillaEjemplo({ fechas: ["2026-05-07"], agentes: 50 })[3]);
  });
});

describe("nombres", () => {
  it("muestra los nombres en mayúscula inicial y con tildes", () => {
    expect(nombrePropio("DIRECCION DE ASISTENCIA PUBLICA")).toBe("Dirección de Asistencia Pública");
    expect(nombrePropio("SECRETARIA DE ATENCION AL CIUDADANO")).toBe("Secretaría de Atención al Ciudadano");
    expect(nombrePropio("San Miguel de Tucuman")).toBe("San Miguel de Tucumán");
  });
});

describe("nombres reales de Civitas", () => {
  it("corrige abreviaturas, el tipeo de origen y pone tilde a -ción", () => {
    expect(nombrePropio("SECRETARIA DE AMBIENTE Y DESARROLO SUST")).toBe("Secretaría de Ambiente y Desarrollo Sust.");
    expect(nombrePropio("SECRETARIA DE ORD. Y CONV.")).toBe("Secretaría de Ord. y Conv.");
    expect(nombrePropio("LIC. EN NUTRICION")).toBe("Lic. en Nutrición");
    expect(nombrePropio("DIRECCION DE INCLUSION")).toBe("Dirección de Inclusión");
  });
});
