import { describe, expect, it } from "vitest";
import { cronAutorizado } from "../lib/cron";
import { FUENTES_PLANILLA, FuenteIncompatible, idDePlanilla, interpretarFuente, type Libro } from "./fuentes";
import { librosEjemplo } from "./fuentes-ejemplo";
import { leerTabla, mesDePeriodo, siNo } from "./tablas";

describe("tablas", () => {
  it("encuentra los encabezados aunque haya filas de título arriba y reconoce columnas por alias", () => {
    const t = leerTabla(
      [["INFORME DE BAJAS"], [], ["Legajo", "Fecha Egreso", "Motivo Baja", "Otra cosa"], [101, "02/12/2026", "RENUNCIA", "x"], [null, null, null]],
      [
        { campo: "legajo", encabezados: ["LEGAJO"], requerida: true },
        { campo: "egreso", encabezados: ["EGRESO", "FECHA EGRESO"], requerida: true },
        { campo: "motivo", encabezados: ["MOTIVOBAJA", "MOTIVO BAJA"] },
        { campo: "edad", encabezados: ["EDAD"] },
      ],
    );
    expect(t?.registros).toHaveLength(1);
    expect(t?.registros[0]).toMatchObject({ legajo: 101, egreso: "02/12/2026", motivo: "RENUNCIA", edad: null, extras: { "OTRA COSA": "x" } });
    expect(t?.faltantes).toEqual(["edad"]);
  });

  it("devuelve null si falta una columna requerida", () => {
    expect(leerTabla([["Nombre", "Edad"], ["X", 3]], [{ campo: "legajo", encabezados: ["LEGAJO"], requerida: true }])).toBeNull();
  });

  it("entiende los períodos escritos de varias formas", () => {
    expect(mesDePeriodo("12/2024")).toBe("2024-12-01");
    expect(mesDePeriodo("DIC-24")).toBe("2024-12-01");
    expect(mesDePeriodo("diciembre 2024")).toBe("2024-12-01");
    expect(mesDePeriodo("cualquier cosa")).toBeNull();
  });

  it("lee sí / no de las planillas", () => {
    expect(siNo("SI")).toBe(true);
    expect(siNo("Sí, comercio")).toBe(true);
    expect(siNo("no")).toBe(false);
    expect(siNo("")).toBeNull();
  });
});

describe("fuentes sincronizadas", () => {
  // Lo que traen las planillas de ejemplo y nunca se puede guardar (D-004, D-008).
  const PROHIBIDO = [/AGENTE DE PRUEBA/, /POSTULANTE DE PRUEBA/, /AF-\d/, /@ejemplo/, /calle de prueba/, /diagn[oó]stico/i, /AUDITOR DE PRUEBA/, /MOTRIZ/, /EXP-\d/, /texto libre/, /20000000000/, /3810000000/, /cv\.ejemplo/];

  for (const f of FUENTES_PLANILLA) {
    it(`${f.nombre}: interpreta la planilla y no guarda datos personales`, () => {
      const { datos, avisos } = interpretarFuente(f.id, librosEjemplo(f.id));
      expect(datos.fuente).toBe(f.id);
      expect(datos.filas.length).toBeGreaterThan(0);
      expect(avisos.filter((a) => a.clave === "columnas-faltantes")).toEqual([]);
      const json = JSON.stringify(datos);
      for (const p of PROHIBIDO) expect(json).not.toMatch(p);
    });
  }

  it("las bajas traen motivo y años trabajados", () => {
    const { datos } = interpretarFuente("bajas", librosEjemplo("bajas"));
    if (datos.fuente !== "bajas") throw new Error();
    expect(datos.filas.every((m) => m.tipo === "baja" && m.motivo && m.anios_trabajados !== null)).toBe(true);
  });

  it("los controles guardan los códigos de novedad y no a quién auditó", () => {
    const { datos } = interpretarFuente("controles", librosEjemplo("controles"));
    if (datos.fuente !== "controles") throw new Error();
    const codigos = new Set(datos.filas.flatMap((c) => Object.keys(c.novedades)));
    expect([...codigos].sort()).toEqual(expect.arrayContaining(["B1", "D5"]));
    expect([...codigos].some((c) => c.startsWith("AUDITOR") || c === "DIA" || c === "MES")).toBe(false);
  });

  it("los renglones de plantilla (solo la fecha) se saltean sin aviso; una fila con datos y sin auditados, no", () => {
    const encabezado = ["FECHA", "MES", "DIA", "AUDITADOS", "PRESENTES", "AUSENTES", "TIPO", "REPARTICION"];
    const libro = (filas: (string | number)[][]) => ({ titulo: "INDICADORES AUDITORIAS", hojas: [{ nombre: "Hoja1", filas: [encabezado, ...filas] }] });
    const control = [46000, 12, 9, 10, 8, 2, "SORPRESIVO", "DIRECCION X"];
    const plantilla = [46001, 12, 10, "", "", "", "", ""];
    const r = interpretarFuente("controles", [libro([control, plantilla, plantilla])]);
    expect(r.datos.filas).toHaveLength(1);
    expect(r.avisos.some((a) => a.clave === "filas-descartadas")).toBe(false);
    const incompleta = [46002, 12, 11, "", 5, "", "SORPRESIVO", ""];
    expect(interpretarFuente("controles", [libro([control, incompleta])]).avisos.some((a) => a.clave === "filas-descartadas")).toBe(true);
  });

  it("una licencia que aparece en dos planillas se cuenta una vez", () => {
    const [libro] = librosEjemplo("licencias");
    const una = interpretarFuente("licencias", [libro]);
    const dos = interpretarFuente("licencias", [libro, { ...libro, titulo: "copia" }]);
    expect(dos.datos.filas).toHaveLength(una.datos.filas.length);
    expect(dos.avisos.map((a) => a.clave)).toContain("repetidas");
  });

  it("las evaluaciones juntan el histórico con la hoja del período", () => {
    const { datos } = interpretarFuente("evaluaciones", librosEjemplo("evaluaciones"));
    if (datos.fuente !== "evaluaciones") throw new Error();
    expect(new Set(datos.filas.map((e) => e.periodo))).toEqual(new Set(["DIC-24", "JUN-25", "DIC-25", "JUN-26"]));
    const conDetalle = datos.filas.find((e) => e.periodo === "JUN-26" && e.puntaje !== null)!;
    expect(conDetalle.funcion).not.toBeNull();
    expect(Object.keys(conDetalle.competencias)).toHaveLength(8);
    // La discapacidad no es una competencia ni se guarda.
    expect(JSON.stringify(datos.filas)).not.toMatch(/DISCAPACIDAD|ANTECEDENTES/);
  });

  it("del censo quedan solo conteos, y de la discapacidad solo sí o no", () => {
    const { datos } = interpretarFuente("censo", librosEjemplo("censo"));
    if (datos.fuente !== "censo") throw new Error();
    expect(datos.filas.find((c) => c.dimension === "total")?.cantidad).toBe(1500);
    expect(new Set(datos.filas.filter((c) => c.dimension === "discapacidad").map((c) => c.categoria))).toEqual(new Set(["Sí", "No"]));
  });

  it("la selección es un embudo por proceso", () => {
    const { datos } = interpretarFuente("seleccion", librosEjemplo("seleccion"));
    if (datos.fuente !== "seleccion") throw new Error();
    expect(new Set(datos.filas.map((c) => c.grupo)).size).toBe(2);
    const etapa = (n: string) => datos.filas.find((c) => c.grupo === "ENTREVISTAS EN D.C.H." && c.dimension === "etapa" && c.categoria === n)?.cantidad ?? 0;
    expect(etapa("Postulaciones")).toBe(260);
    expect(etapa("Entrevistados")).toBeLessThanOrEqual(etapa("Aplican"));
  });

  it("una planilla que no es de la fuente da un error para mostrar", () => {
    const otra: Libro = { titulo: "Otra", hojas: [{ nombre: "Hoja1", filas: [["Nombre", "Teléfono"], ["X", "1"]] }] };
    expect(() => interpretarFuente("controles", [otra])).toThrow(FuenteIncompatible);
  });

  it("saca el ID del link de Google Sheets", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-";
    expect(idDePlanilla(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(id);
    expect(idDePlanilla(id)).toBe(id);
    expect(idDePlanilla("https://example.com/planilla")).toBeNull();
  });
});

describe("cron", () => {
  const secreto = "a".repeat(40);
  it("solo acepta el secreto exacto", () => {
    expect(cronAutorizado(`Bearer ${secreto}`, secreto)).toBe(true);
    expect(cronAutorizado(`Bearer ${secreto}x`, secreto)).toBe(false);
    expect(cronAutorizado(null, secreto)).toBe(false);
  });
  it("sin secreto configurado (o uno corto), nunca", () => {
    expect(cronAutorizado("Bearer ", undefined)).toBe(false);
    expect(cronAutorizado("Bearer corto", "corto")).toBe(false);
  });
});
