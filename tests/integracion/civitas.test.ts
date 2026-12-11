// La fuente Civitas sobre PGlite en memoria, con un lector de prueba en lugar del SQL Server.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import type { Celda } from "@/domain/celdas";
import { HOJAS_CIVITAS } from "@/domain/civitas";
import type { Libro } from "@/domain/fuentes";
import { guardarCorte } from "@/features/carga/importar";
import { REFERENCIA_CIVITAS } from "@/features/sincronizacion/lectores";
import { ErrorLectura, sincronizarFuente, sincronizarTodas, type Lector } from "@/features/sincronizacion/motor";
import { ejecutorPglite } from "@/lib/db/adaptadores";
import { aplicarMigraciones, type Ejecutor } from "@/lib/db/esquema";

let db: Ejecutor;
const contar = async (tabla: string, where = "true") => (await db.query<{ n: number }>(`select count(*)::int as n from ${tabla} where ${where}`))[0].n;
const cortesCivitas = async () =>
  (await db.query<{ fecha: string; filas: number }>("select to_char(fecha, 'YYYY-MM-DD') as fecha, filas from cortes where origen = 'civitas' order by fecha")).map(
    (c) => `${c.fecha}:${c.filas}`,
  );

/** Un Civitas con `n` agentes activos (convenio 1, ingresados antes del período de movimientos) y alguien que entró y se fue. */
function civitas(n: number, liquidacion = "2026-12-20"): Libro {
  const hoja = (nombre: keyof typeof HOJAS_CIVITAS, filas: Celda[][]) => ({ nombre, filas: [[...HOJAS_CIVITAS[nombre]], ...filas] });
  // LEGAJO, PERSONA, CONVENIO, REGIMEN, SECTOR, LUGAR, CATEGORIA, AGRUPAMIENTO, ANTIGUEDAD, INGRESO, EGRESO, FIN_CONTRATO, ULTIMA_LIQUIDACION, MOTIVO_BAJA
  const activos: Celda[][] = Array.from({ length: n }, (_, i) => [1000 + i, i, 1, 4, 310, 310, 20, null, 5, "2021-02-01", null, null, liquidacion, null]);
  // Civitas da de baja pasando el legajo al convenio 5; el historial dice que antes era del 8.
  const baja: Celda[] = [999, 999, 5, 1, 310, 310, 10, null, 2, "2024-02-01", "2026-11-15", null, "2026-11-20", 2];
  return {
    titulo: "Civitas · prueba",
    hojas: [
      hoja("LEGAJOS", [...activos, baja]),
      hoja("CONVENIOS", [[1, "ESCALAFON MUNICIPAL"], [8, "CONTRATADOS ASIMILADOS"]]),
      hoja("SECTORES", [[310, "SECRETARIA DE GOBIERNO", 3]]),
      hoja("SECRETARIAS", [[3, "SECRETARIA DE GOBIERNO"]]),
      hoja("LUGARES", [[310, "SECRETARIA DE GOBIERNO"]]),
      hoja("MOTIVOS_BAJA", [[2, "RENUNCIA"]]),
      hoja("ANTERIOR_A_LA_BAJA", [[999, 8, 310]]),
    ],
  };
}
const lectorDe =
  (libro: Libro): Lector =>
  async (ref) => {
    if (ref !== REFERENCIA_CIVITAS) throw new Error("referencia inesperada");
    return libro;
  };

beforeAll(async () => {
  db = ejecutorPglite(await PGlite.create());
  await aplicarMigraciones(db);
  await db.query("update fuentes set planillas = $1, activa = true where id = 'civitas'", [[REFERENCIA_CIVITAS]]);
});

describe("fuente Civitas", () => {
  it("guarda el corte del día y las altas y bajas", async () => {
    const r = await sincronizarFuente(db, "civitas", lectorDe(civitas(3)), { hoy: "2026-12-09" });
    expect(r).toMatchObject({ estado: "ok", filas: 3 });
    expect(r.mensaje).toMatch(/Corte del 09\/12\/2026 con 3 agentes, más 1 alta y 1 baja/);
    expect(await cortesCivitas()).toEqual(["2026-12-09:3"]);
    expect(await contar("dotacion")).toBe(3);
    expect(await contar("movimientos", "tipo = 'baja' and motivo = 'RENUNCIA'")).toBe(1);
  });

  it("en Datos, altas y bajas figuran como «Desde Civitas» con lo que trajo, no como sin configurar", async () => {
    const { estadoFuentes } = await import("@/features/sincronizacion/consultas");
    const fuentes = await estadoFuentes((texto, params) => db.query(texto, params));
    const de = (id: string) => fuentes.find((f) => f.id === id);
    expect(de("altas")).toMatchObject({ desdeCivitas: true, estado: "ok", filas: 1, planillas: [] });
    expect(de("bajas")).toMatchObject({ desdeCivitas: true, estado: "ok", filas: 1 });
    expect(de("controles")?.desdeCivitas).toBeUndefined();
    expect(de("reubicaciones")).toBeUndefined();
  });

  it("deja un corte por mes: el del mes en curso se reemplaza", async () => {
    await sincronizarFuente(db, "civitas", lectorDe(civitas(4)), { hoy: "2026-12-15" });
    expect(await cortesCivitas()).toEqual(["2026-12-15:4"]);
    // Mismos datos en otro mes: igual se arma el corte del mes nuevo.
    const r = await sincronizarFuente(db, "civitas", lectorDe(civitas(4)), { hoy: "2027-01-05" });
    expect(r.estado).toBe("ok");
    expect(await cortesCivitas()).toEqual(["2026-12-15:4", "2027-01-05:4"]);
    expect((await sincronizarFuente(db, "civitas", lectorDe(civitas(4)), { hoy: "2027-01-06" })).estado).toBe("sin-cambios");
  });

  it("con Civitas en uso, las planillas de altas y bajas no se leen", async () => {
    await db.query("update fuentes set planillas = $1 where id in ('altas', 'bajas')", [["ejemplo:altas:0"]]);
    const rs = await sincronizarTodas(db, lectorDe(civitas(4)), { hoy: "2027-01-06" });
    expect(rs.find((r) => r.fuente === "altas")).toMatchObject({ estado: "sin-configurar", mensaje: expect.stringMatching(/salen de Civitas/) });
    expect(await contar("movimientos", "tipo = 'baja'")).toBe(1);
  });

  it("no pisa un corte subido a mano", async () => {
    await guardarCorte(db, { fecha: "2027-01-20", archivo: "export.xlsx", agentes: [], avisos: [] });
    const r = await sincronizarFuente(db, "civitas", lectorDe(civitas(5)), { hoy: "2027-01-20" });
    expect(r).toMatchObject({ estado: "error", mensaje: expect.stringMatching(/subido a mano/) });
    expect(await cortesCivitas()).toEqual(["2026-12-15:4", "2027-01-05:4"]);
  });

  it("si no se puede leer Civitas, quedan los datos anteriores", async () => {
    const lector: Lector = async () => {
      throw new ErrorLectura("civitas-login", "Civitas rechazó el usuario.");
    };
    const r = await sincronizarFuente(db, "civitas", lector, { hoy: "2027-01-21" });
    expect(r).toMatchObject({ estado: "error", mensaje: "Civitas rechazó el usuario." });
    expect(await cortesCivitas()).toEqual(["2026-12-15:4", "2027-01-05:4"]);
    expect(await contar("movimientos")).toBe(2);
  });

  it("completa sexo, edad y título con el último corte subido a mano, aunque Civitas no haya cambiado", async () => {
    const vacio = Object.fromEntries(
      ["convenio_codigo", "situacion", "reparticion_codigo", "reparticion", "secretaria", "lugar_trabajo_codigo", "reparticion_trabajo", "secretaria_trabajo", "categoria",
        "antiguedad_anios", "fecha_ingreso", "fecha_fin_contrato", "fecha_egreso", "agrupamiento"].map((c) => [c, null]),
    );
    const agente = { ...vacio, legajo: 1001, sexo: "FEMENINO", fecha_nacimiento: "1980-03-10", edad: 46, localidad: "YERBA BUENA", tipo_titulo: null, nivel_titulo: "SECUNDARIO", titulo: null, funcion: "ADMINISTRATIVA" };
    await guardarCorte(db, { fecha: "2027-01-25", archivo: "export.xlsx", agentes: [agente as never], avisos: [] });
    // Mismo Civitas y mismo mes que la última lectura buena: cambia solo el corte manual.
    const r = await sincronizarFuente(db, "civitas", lectorDe(civitas(4)), { hoy: "2027-01-28" });
    expect(r.estado).toBe("ok");
    expect(r.avisos.map((a) => a.clave)).toContain("datos-del-ultimo-corte");
    const [a] = await db.query<{ sexo: string; edad: number; localidad: string; nivel_titulo: string }>(
      "select sexo, edad, localidad, nivel_titulo from agentes_corte a join cortes c on c.id = a.corte_id where c.origen = 'civitas' and c.fecha = '2027-01-28' and legajo = 1001",
    );
    expect(a).toEqual({ sexo: "FEMENINO", edad: 46, localidad: "YERBA BUENA", nivel_titulo: "SECUNDARIO" });
  });
});
