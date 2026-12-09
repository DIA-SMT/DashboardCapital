import { describe, expect, it } from "vitest";
import { completarDatosPersonales, HOJAS_CIVITAS, interpretarCivitas } from "./civitas";
import type { Celda } from "./celdas";
import { FuenteIncompatible, type Libro } from "./fuentes";

type Legajo = Partial<Record<(typeof HOJAS_CIVITAS.LEGAJOS)[number], Celda>>;

/** Un Civitas mínimo, con las mismas hojas y encabezados que arma el lector. */
function libroCivitas(legajos: Legajo[], anteriores: Celda[][] = []): Libro {
  const hoja = (nombre: keyof typeof HOJAS_CIVITAS, filas: Celda[][]) => ({ nombre, filas: [[...HOJAS_CIVITAS[nombre]], ...filas] });
  return {
    titulo: "Civitas · prueba",
    hojas: [
      hoja("LEGAJOS", legajos.map((l) => HOJAS_CIVITAS.LEGAJOS.map((e) => l[e] ?? null))),
      hoja("CONVENIOS", [[1, "ESCALAFON MUNICIPAL"], [8, "CONTRATADOS ASIMILADOS"], [14, "DOCENTE"], [16, "DOCENTES CON MAS DE UN CARGO"], [17, "CONTR LOCACION ADM"]]),
      hoja("SECTORES", [[310, "SECRETARIA  DE GOBIERNO", 3], [1412, "DIRECCION DE INTELIGENCIA ARTIFICIAL", 14]]),
      hoja("SECRETARIAS", [[3, "SECRETARIA DE GOBIERNO"], [14, "SECRETARIA DE INNOVACION TECNOLOGICA"]]),
      hoja("LUGARES", [[310, "SECRETARIA DE GOBIERNO"], [1412, "DIRECCION DE INTELIGENCIA ARTIFICIAL"]]),
      hoja("MOTIVOS_BAJA", [[2, "RENUNCIA"], [3, "JUBILACION ORDINARIA"]]),
      hoja("ANTERIOR_A_LA_BAJA", anteriores),
    ],
  };
}

const activo = (legajo: number, extra: Legajo = {}): Legajo => ({
  LEGAJO: legajo,
  PERSONA: legajo * 10,
  CONVENIO: 1,
  REGIMEN: 4,
  SECTOR: 310,
  LUGAR: 1412,
  CATEGORIA: 22,
  AGRUPAMIENTO: "000002",
  ANTIGUEDAD: 12,
  INGRESO: "2014-03-01",
  ULTIMA_LIQUIDACION: "2026-12-20",
  ...extra,
});

const HOY = "2026-12-09";

describe("interpretarCivitas", () => {
  it("arma la nómina con los nombres de los catálogos", () => {
    const { agentes, ultimaLiquidacion } = interpretarCivitas([libroCivitas([activo(100)])], HOY);
    expect(ultimaLiquidacion).toBe("2026-12-20");
    expect(agentes).toEqual([
      expect.objectContaining({
        legajo: 100,
        convenio_codigo: 1,
        situacion: "4",
        reparticion_codigo: 310,
        reparticion: "SECRETARIA DE GOBIERNO",
        secretaria: "SECRETARIA DE GOBIERNO",
        lugar_trabajo_codigo: 1412,
        reparticion_trabajo: "DIRECCION DE INTELIGENCIA ARTIFICIAL",
        secretaria_trabajo: "SECRETARIA DE INNOVACION TECNOLOGICA",
        categoria: 22,
        agrupamiento: "2",
        antiguedad_anios: 12,
        fecha_ingreso: "2014-03-01",
        sexo: null,
        edad: null,
      }),
    ]);
  });

  it("deja afuera a quien tiene egreso, no se liquida hace meses o es un segundo cargo docente", () => {
    const { agentes } = interpretarCivitas(
      [
        libroCivitas([
          activo(1),
          activo(2, { EGRESO: "2026-11-30" }),
          activo(3, { EGRESO: "2027-03-31" }),
          activo(4, { ULTIMA_LIQUIDACION: "2024-06-20" }),
          activo(5, { ULTIMA_LIQUIDACION: "2026-11-30" }),
          activo(6, { CONVENIO: 14, PERSONA: 99 }),
          activo(7, { CONVENIO: 16, PERSONA: 99 }),
          activo(8, { CONVENIO: 16, PERSONA: 88 }),
        ]),
      ],
      HOY,
    );
    // 3 egresa más adelante; 5 se liquidó el mes anterior; 8 solo tiene el cargo del convenio 16.
    expect(agentes.map((a) => a.legajo)).toEqual([1, 3, 5, 6, 8]);
  });

  it("arma altas y bajas de los últimos años, sin los convenios que no son movimientos de personal", () => {
    const { movimientos } = interpretarCivitas(
      [
        libroCivitas([
          activo(1, { INGRESO: "2026-11-03", CONVENIO: 8 }),
          activo(2, { INGRESO: "2016-05-02", EGRESO: "2026-10-31", MOTIVO_BAJA: 3, ULTIMA_LIQUIDACION: "2026-10-20" }),
          activo(3, { INGRESO: "2020-01-02" }),
          activo(4, { INGRESO: "2026-06-01", CONVENIO: 17, ULTIMA_LIQUIDACION: null }),
          activo(5, { INGRESO: "2026-12-15" }),
        ]),
      ],
      HOY,
    );
    expect(movimientos).toEqual([
      expect.objectContaining({ tipo: "alta", legajo: 1, fecha: "2026-11-03", convenio: "CONTRATADOS ASIMILADOS", secretaria: "SECRETARIA DE GOBIERNO" }),
      expect.objectContaining({ tipo: "baja", legajo: 2, fecha: "2026-10-31", motivo: "JUBILACION ORDINARIA", motivo_codigo: "3", anios_trabajados: 10.5, edad: null }),
    ]);
  });

  it("toma las bajas del convenio 5 con el convenio y la repartición que tenían antes", () => {
    const baja = { EGRESO: "2026-09-30", MOTIVO_BAJA: 2, ULTIMA_LIQUIDACION: "2026-09-20" } as const;
    const { agentes, movimientos, avisos } = interpretarCivitas(
      [
        libroCivitas(
          [
            activo(1, { ...baja, CONVENIO: 5, SECTOR: 310, INGRESO: "2025-03-01" }),
            activo(2, { ...baja, CONVENIO: 5, SECTOR: 310 }),
            activo(3, { ...baja, CONVENIO: 5, EGRESO: "2025-02-28" }),
            activo(4, { ...baja, CONVENIO: 5 }),
            activo(9),
          ],
          [[1, 8, 1412], [2, 1, null], [4, 16, 310]],
        ),
      ],
      HOY,
    );
    expect(agentes.map((a) => a.legajo)).toEqual([9]);
    expect(movimientos).toEqual([
      expect.objectContaining({ tipo: "alta", legajo: 1, convenio_codigo: 8, reparticion_codigo: 1412 }),
      expect.objectContaining({ tipo: "baja", legajo: 1, fecha: "2026-09-30", convenio: "CONTRATADOS ASIMILADOS", reparticion: "DIRECCION DE INTELIGENCIA ARTIFICIAL", motivo: "RENUNCIA" }),
      // Sin repartición en el historial: queda la del legajo.
      expect.objectContaining({ tipo: "baja", legajo: 2, convenio: "ESCALAFON MUNICIPAL", reparticion_codigo: 310 }),
      // Antes del historial: baja sin convenio, y se avisa.
      expect.objectContaining({ tipo: "baja", legajo: 3, fecha: "2025-02-28", convenio_codigo: null, convenio: null, reparticion_codigo: 310 }),
      // 4 era un segundo cargo docente: no es un movimiento de personal.
    ]);
    expect(avisos.find((a) => a.clave === "bajas-sin-convenio")?.mensaje).toMatch(/^Una baja no tiene convenio/);
  });

  it("con los convenios que se cuentan, deja afuera los movimientos de los demás", () => {
    const libro = libroCivitas([activo(1, { INGRESO: "2026-11-03", CONVENIO: 8 }), activo(2, { INGRESO: "2026-11-03", CONVENIO: 23 }), activo(3, { INGRESO: "2026-11-03", CONVENIO: 5 })]);
    const { movimientos } = interpretarCivitas([libro], HOY, new Set([1, 8, 14]));
    // 3 está de baja y sin historial: sin convenio no se sabe, y queda.
    expect(movimientos.map((m) => m.legajo)).toEqual([1, 3]);
  });

  it("avisa qué no trae Civitas y no guarda datos personales", () => {
    const { agentes, avisos } = interpretarCivitas([libroCivitas([activo(1, { SECTOR: 999 })])], HOY);
    expect(avisos.map((a) => a.clave)).toEqual(["columnas-faltantes", "sectores-desconocidos"]);
    expect(Object.keys(agentes[0])).not.toContain("persona");
    for (const campo of ["fecha_nacimiento", "localidad", "titulo", "funcion"] as const) expect(agentes[0][campo]).toBeNull();
  });

  it("si falta una tabla o una columna, no carga nada", () => {
    const libro = libroCivitas([activo(1)]);
    expect(() => interpretarCivitas([{ ...libro, hojas: libro.hojas.filter((h) => h.nombre !== "SECTORES") }], HOY)).toThrow(FuenteIncompatible);
    expect(() => interpretarCivitas([libroCivitas([])], HOY)).toThrow(FuenteIncompatible);
  });
});

describe("completarDatosPersonales", () => {
  const base = () =>
    interpretarCivitas(
      [libroCivitas([activo(1), activo(2), activo(3, { INGRESO: "2025-06-02", EGRESO: "2026-10-31", ULTIMA_LIQUIDACION: "2026-10-20", MOTIVO_BAJA: 2 })])],
      HOY,
    );
  const datos = (legajo: number, fecha_nacimiento: string) => ({
    legajo,
    sexo: "FEMENINO" as const,
    fecha_nacimiento,
    localidad: "SAN MIGUEL DE TUCUMAN",
    tipo_titulo: "UNIVERSITARIO",
    nivel_titulo: "GRADO",
    titulo: "ABOGADA",
    funcion: "ADMINISTRATIVA",
  });

  it("toma los datos del último corte manual y calcula la edad a cada fecha", () => {
    const r = completarDatosPersonales(base(), [datos(1, "1980-12-10"), datos(3, "1990-01-15")], "2026-12-02");
    expect(r.agentes[0]).toMatchObject({ legajo: 1, sexo: "FEMENINO", localidad: "SAN MIGUEL DE TUCUMAN", titulo: "ABOGADA", edad: 45 });
    // 2 no estaba en ningún corte: sigue sin datos.
    expect(r.agentes[1]).toMatchObject({ legajo: 2, sexo: null, edad: null });
    expect(r.movimientos.find((m) => m.tipo === "baja")).toMatchObject({ legajo: 3, edad: 36 });
    expect(r.avisos.map((a) => a.clave)).toEqual(["datos-del-ultimo-corte"]);
    expect(r.avisos[0].mensaje).toMatch(/02\/12\/2026.*Un agente no estaba en ningún corte/);
  });

  it("sin cortes manuales deja el aviso de lo que falta", () => {
    const r = completarDatosPersonales(base(), [], null);
    expect(r.avisos.map((a) => a.clave)).toContain("columnas-faltantes");
  });
});
