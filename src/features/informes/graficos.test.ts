import { describe, expect, it } from "vitest";
import { dibujo, graficosDe, marcasEje } from "./graficos";
import type { DatosInforme } from "./redactar";

const datos: DatosInforme = {
  nomina: {
    corte: "2026-12-02",
    porConvenio: [
      { etiqueta: "PLANTA PERMANENTE", cantidad: 2770, porcentaje: 61.1 },
      { etiqueta: "CONTRATADO", cantidad: 1220, porcentaje: 26.9 },
    ],
    porSecretaria: Array.from({ length: 10 }, (_, i) => ({ etiqueta: `SECRETARIA ${i + 1} CON UN NOMBRE MUY LARGO QUE NO ENTRA EN LA HOJA`, cantidad: 100 - i, porcentaje: 1 })),
    porEdad: [
      { etiqueta: "Hasta 29", cantidad: 309 },
      { etiqueta: "30 a 39", cantidad: 842 },
      { etiqueta: "Sin dato", cantidad: 2 },
    ],
  },
  evolucion: { puntos: [{ fecha: "2026-11-27", total: 4532 }, { fecha: "2026-12-02", total: 4532 }] },
  altasYBajas: { error: "No encontré la secretaría «Cultura»." },
  auditorias: {
    periodo: "2025",
    porMes: [
      { mes: "2025-01", ausentismo: 8.3 },
      { mes: "2025-02", ausentismo: 9.1 },
    ],
    porSecretaria: [
      { etiqueta: "SALUD", auditados: 100, ausentismo: 5 },
      { etiqueta: "GOBIERNO", auditados: 200, ausentismo: 14 },
      { etiqueta: "SIN CONTROLES", auditados: 0, ausentismo: 0 },
    ],
  },
};

describe("graficosDe", () => {
  const g = graficosDe(datos);

  it("elige los gráficos según las cifras que hay, sin los que dieron error", () => {
    expect(g.map((x) => `${x.tipo}: ${x.titulo}`)).toEqual([
      "barras: Agentes por convenio",
      "barras: Agentes por secretaría",
      "columnas: Agentes por edad",
      "lineas: Evolución de la dotación",
      "lineas: Ausentismo por mes",
      "barras: Ausentismo por secretaría",
    ]);
  });

  it("escribe los valores y cuenta lo que no entra", () => {
    const convenio = g[0];
    expect(convenio.tipo === "barras" && convenio.filas[0].texto).toBe("2.770 · 61,1 %");
    const secretaria = g[1];
    expect(secretaria.tipo === "barras" && secretaria.filas).toHaveLength(8);
    expect(secretaria.tipo === "barras" && secretaria.resto).toBe("Y 2 más, con 183 agentes (en la tabla).");
    const edad = g[2];
    expect(edad.tipo === "columnas" && edad.filas.map((f) => f.etiqueta)).toEqual(["Hasta 29", "30 a 39"]);
  });

  it("los meses pasan a fecha y el ausentismo por secretaría va de mayor a menor, sin las que no tienen controles", () => {
    const mensual = g[4];
    expect(mensual.tipo === "lineas" && mensual.series[0].puntos[0]).toEqual({ fecha: "2025-01-01", valor: 8.3 });
    const aus = g[5];
    expect(aus.tipo === "barras" && aus.filas.map((f) => f.texto)).toEqual(["14,0 % de 200", "5,0 % de 100"]);
  });

  it("sin cifras no hay gráficos", () => {
    expect(graficosDe({})).toEqual([]);
  });
});

describe("dibujo", () => {
  it("nada se sale del ancho ni del alto, y los textos largos se recortan", () => {
    for (const g of graficosDe(datos)) {
      const d = dibujo(g, 515);
      for (const f of d.formas) {
        if (f.f === "rect") {
          expect(f.x).toBeGreaterThanOrEqual(0);
          expect(f.x + f.w).toBeLessThanOrEqual(515.01);
          expect(f.y + f.h).toBeLessThanOrEqual(d.alto + 0.01);
        }
        if (f.f === "texto") {
          expect(f.y).toBeLessThanOrEqual(d.alto);
          expect(f.texto.length).toBeLessThan(80);
        }
      }
    }
    const secretaria = dibujo(graficosDe(datos)[1], 250);
    expect(secretaria.formas.some((f) => f.f === "texto" && f.texto.endsWith("…"))).toBe(true);
  });

  it("la leyenda aparece solo con más de una serie", () => {
    const una = dibujo(graficosDe(datos)[4], 515);
    expect(una.leyenda).toEqual([]);
    const dos = dibujo(
      {
        tipo: "lineas",
        titulo: "Altas y bajas por mes",
        series: [
          { nombre: "Altas", serie: 1, puntos: [{ fecha: "2025-01-01", valor: 3 }, { fecha: "2025-02-01", valor: 5 }], total: "8" },
          { nombre: "Bajas", serie: 2, puntos: [{ fecha: "2025-01-01", valor: 4 }, { fecha: "2025-02-01", valor: 1 }], total: "5" },
        ],
        formato: "numero",
        desdeCero: true,
        mensual: true,
      },
      515,
    );
    expect(dos.leyenda).toEqual([
      { nombre: "Altas", serie: 1, total: "8" },
      { nombre: "Bajas", serie: 2, total: "5" },
    ]);
  });

  it("el eje tiene marcas redondas que cubren el máximo", () => {
    expect(marcasEje(4532, true)).toEqual([0, 2000, 4000, 6000]);
    expect(marcasEje(9.8, false)).toEqual([0, 2.5, 5, 7.5, 10]);
  });
});
