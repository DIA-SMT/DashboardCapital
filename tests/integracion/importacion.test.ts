// Circuito completo sobre PGlite en memoria: migraciones, importación de la planilla de ejemplo
// y las consultas del tablero, con las mismas funciones que usa la app.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { generarPlanillaEjemplo } from "@/domain/datos-ejemplo";
import { interpretarCorte } from "@/domain/corte";
import { guardarCorte, importarPlanilla } from "@/features/carga/importar";
import { compararConAnterior, contarPor, evolucion, movimientosPorCorte, resumen } from "@/features/tablero/consultas";
import { resolverFiltro } from "@/features/tablero/filtros";
import { ejecutorPglite } from "@/lib/db/adaptadores";
import { aplicarMigraciones, type Ejecutor } from "@/lib/db/esquema";
import type { Consulta } from "@/lib/db";

const FECHAS = ["2026-09-03", "2026-10-28", "2026-12-02"];
let db: Ejecutor;
let q: Consulta;

beforeAll(async () => {
  db = ejecutorPglite(await PGlite.create());
  await aplicarMigraciones(db);
  q = db.query as Consulta;
  const r = await importarPlanilla(db, generarPlanillaEjemplo({ fechas: FECHAS, agentes: 600 }), { archivo: "prueba.xlsx" });
  expect(r.cortes).toHaveLength(3);
  expect(r.omitidos).toEqual([]);
  expect(r.puntosHistoricos).toBeGreaterThan(0);
});

describe("importación", () => {
  it("guarda cada corte con todos sus agentes", async () => {
    const filas = await q<{ fecha: string; filas: number; agentes: number }>(
      "select to_char(fecha, 'YYYY-MM-DD') as fecha, filas, (select count(*)::int from agentes_corte a where a.corte_id = c.id) as agentes from cortes c order by fecha",
    );
    expect(filas.map((f) => f.fecha)).toEqual(FECHAS);
    for (const f of filas) expect(f.agentes).toBe(f.filas);
  });

  it("no pisa un corte existente salvo que se pida", async () => {
    const hoja = generarPlanillaEjemplo({ fechas: ["2026-12-02"], agentes: 10 }).find((h) => h.nombre === "02-12-2026")!;
    const { agentes, avisos } = interpretarCorte(hoja.filas, "2026-12-02");
    await expect(guardarCorte(db, { fecha: "2026-12-02", archivo: "x.xlsx", agentes, avisos })).rejects.toThrow(/Ya hay un corte/);
    // Con «reemplazar» sí, en una fecha nueva para no tocar los otros tests.
    const r = await guardarCorte(db, { fecha: "2025-01-15", archivo: "x.xlsx", agentes, avisos });
    const r2 = await guardarCorte(db, { fecha: "2025-01-15", archivo: "x.xlsx", agentes, avisos, reemplazar: true });
    expect(r.reemplazado).toBe(false);
    expect(r2.reemplazado).toBe(true);
    await q("delete from cortes where fecha = '2025-01-15'");
  });

  it("avisa los convenios que no están en el catálogo y no los cuenta", async () => {
    const hoja = generarPlanillaEjemplo({ fechas: ["2025-02-01"], agentes: 5 }).find((h) => h.nombre === "01-02-2025")!;
    const { agentes, avisos } = interpretarCorte(hoja.filas, "2025-02-01");
    agentes[0].convenio_codigo = 77;
    const r = await guardarCorte(db, { fecha: "2025-02-01", archivo: "x.xlsx", agentes, avisos });
    expect(r.avisos.map((a) => a.clave)).toContain("convenios-desconocidos");
    expect(r.enDotacion).toBeLessThan(5);
    await q("delete from cortes where fecha = '2025-02-01'");
  });
});

describe("consultas del tablero", () => {
  it("el resumen cuenta solo la dotación del último corte", async () => {
    const { filtro } = (await resolverFiltro(q, {}))!;
    expect(filtro.fecha).toBe("2026-12-02");
    const r = await resumen(q, filtro);
    const [{ dotacion }] = await q<{ dotacion: number }>("select count(*)::int as dotacion from dotacion where corte_id = $1", [filtro.corteId]);
    expect(r.total).toBe(dotacion);
    expect(r.mujeres + r.varones).toBe(r.total);
    expect(r.edad_promedio).toBeGreaterThan(30);
    const porGrupo = await contarPor(q, filtro, "grupo");
    expect(porGrupo.reduce((s, g) => s + g.cantidad, 0)).toBe(r.total);
  });

  it("la antigüedad se cuenta desde el ingreso hasta la fecha del corte", async () => {
    const { filtro } = (await resolverFiltro(q, {}))!;
    const r = await resumen(q, filtro);
    const rangos = await contarPor(q, filtro, "rango_antiguedad");
    expect(rangos.reduce((s, x) => s + x.cantidad, 0)).toBe(r.total);
    const [{ esperados }] = await q<{ esperados: number }>(
      "select count(*)::int as esperados from dotacion where corte_id = $1 and fecha_ingreso > date '2026-12-02' - interval '5 years'",
      [filtro.corteId],
    );
    expect(rangos.find((x) => x.etiqueta === "Menos de 5")?.cantidad ?? 0).toBe(esperados);
  });

  it("los filtros por URL acotan los conteos", async () => {
    const { filtro } = (await resolverFiltro(q, { secretaria: "SECRETARIA GENERAL", convenio: "CONTRATADO" }))!;
    const r = await resumen(q, filtro);
    const secretarias = await contarPor(q, filtro, "secretaria");
    expect(secretarias.map((s) => s.etiqueta)).toEqual(["SECRETARIA GENERAL"]);
    expect(r.total).toBe(secretarias[0].cantidad);
    // Un filtro inválido se ignora en lugar de romper la página.
    const { filtro: f2 } = (await resolverFiltro(q, { convenio: "'; drop table cortes; --", reparticion: "abc", corte: "1999-01-01" }))!;
    expect(f2).toMatchObject({ grupo: null, reparticion: null, fecha: "2026-12-02" });
  });

  it("las altas y bajas cierran con la diferencia de totales", async () => {
    const { filtro } = (await resolverFiltro(q, {}))!;
    const c = (await compararConAnterior(q, filtro))!;
    const r = await resumen(q, filtro);
    expect(c.fecha).toBe("2026-10-28");
    expect(r.total - c.total_anterior).toBe(c.altas - c.bajas);
    const movs = await movimientosPorCorte(q, filtro);
    expect(movs.map((m) => m.fecha)).toEqual(["2026-10-28", "2026-12-02"]);
    expect(movs.at(-1)).toMatchObject({ altas: c.altas, bajas: c.bajas });
  });

  it("la evolución suma los históricos sin filtro y solo los cortes con filtro", async () => {
    const sin = await evolucion(q, { secretaria: null, reparticion: null, grupo: null }, "grupo");
    expect(sin.conHistorico).toBe(true);
    expect(sin.total.length).toBeGreaterThan(FECHAS.length);
    expect(sin.total.slice(-3).map((p) => p.fecha)).toEqual(FECHAS);
    const con = await evolucion(q, { secretaria: "SECRETARIA GENERAL", reparticion: null, grupo: null }, "grupo");
    expect(con.conHistorico).toBe(false);
    expect(con.total.map((p) => p.fecha)).toEqual(FECHAS);
  });
});
