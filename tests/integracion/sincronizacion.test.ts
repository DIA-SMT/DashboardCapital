// Sincronización de las fuentes sobre PGlite en memoria, con las planillas de ejemplo y un lector
// de prueba en lugar de Google.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { librosEjemplo } from "@/domain/fuentes-ejemplo";
import type { Libro } from "@/domain/fuentes";
import { cargarFuentesEjemplo, crearLector } from "@/features/sincronizacion/lectores";
import { ErrorLectura, sincronizarFuente, type Lector } from "@/features/sincronizacion/motor";
import { ejecutorPglite } from "@/lib/db/adaptadores";
import { aplicarMigraciones, type Ejecutor } from "@/lib/db/esquema";

let db: Ejecutor;
const contar = async (tabla: string, where = "true") => (await db.query<{ n: number }>(`select count(*)::int as n from ${tabla} where ${where}`))[0].n;
const fuente = async (id: string) =>
  (await db.query<{ estado: string; filas: number; mensaje: string; huella: string | null }>("select estado, filas, mensaje, huella from fuentes where id = $1", [id]))[0];

beforeAll(async () => {
  db = ejecutorPglite(await PGlite.create());
  await aplicarMigraciones(db);
});

describe("sincronización", () => {
  it("carga las ocho fuentes de ejemplo", async () => {
    const r = await cargarFuentesEjemplo(db);
    expect(r.map((x) => x.estado)).toEqual(Array(8).fill("ok"));
    expect(await contar("movimientos", "tipo = 'alta'")).toBe(403);
    expect(await contar("movimientos", "tipo = 'baja'")).toBe(475);
    expect(await contar("reubicaciones")).toBe(126);
    expect(await contar("controles")).toBe(380);
    expect(await contar("licencias")).toBe(1850);
    expect(await contar("evaluaciones")).toBeGreaterThan(4000);
    expect(await contar("conteos", "fuente = 'censo'")).toBeGreaterThan(0);
    expect(await contar("sincronizaciones", "estado = 'ok'")).toBe(8);
  });

  it("si la planilla no cambió, no vuelve a escribir", async () => {
    const antes = await fuente("controles");
    const r = await sincronizarFuente(db, "controles", crearLector({ desarrollo: true }));
    expect(r.estado).toBe("sin-cambios");
    expect(r.filas).toBe(380);
    expect((await fuente("controles")).huella).toBe(antes.huella);
  });

  it("reemplaza los datos cuando la planilla cambia", async () => {
    const [libro] = librosEjemplo("reubicaciones");
    const recortado: Libro = { ...libro, hojas: [{ ...libro.hojas[0], filas: libro.hojas[0].filas.slice(0, 11) }] };
    const lector: Lector = async () => recortado;
    const r = await sincronizarFuente(db, "reubicaciones", lector);
    expect(r).toMatchObject({ estado: "ok", filas: 10 });
    expect(await contar("reubicaciones")).toBe(10);
  });

  it("si no se puede leer, deja los datos anteriores y el error para mostrar", async () => {
    const lector: Lector = async () => {
      throw new ErrorLectura("planilla-sin-acceso", "No se puede abrir la planilla.");
    };
    const r = await sincronizarFuente(db, "bajas", lector, { origen: "automatica" });
    expect(r.estado).toBe("error");
    expect(await contar("movimientos", "tipo = 'baja'")).toBe(475);
    expect(await fuente("bajas")).toMatchObject({ estado: "error", filas: 475, mensaje: "No se puede abrir la planilla." });
    // Después de un error, la próxima lectura vuelve a escribir aunque la planilla sea la misma.
    expect((await sincronizarFuente(db, "bajas", crearLector({ desarrollo: true }))).estado).toBe("ok");
  });

  it("un error inesperado no muestra su detalle", async () => {
    const lector: Lector = async () => {
      throw new Error("detalle interno con datos");
    };
    const r = await sincronizarFuente(db, "censo", lector);
    expect(r.estado).toBe("error");
    expect(r.mensaje).not.toMatch(/detalle interno/);
  });

  it("una planilla equivocada no borra lo que había", async () => {
    const lector: Lector = async () => ({ titulo: "Otra", hojas: [{ nombre: "Hoja1", filas: [["Nombre"], ["X"]] }] });
    const r = await sincronizarFuente(db, "licencias", lector);
    expect(r.estado).toBe("error");
    expect(r.mensaje).toMatch(/Ninguna hoja tiene las columnas/);
    expect(await contar("licencias")).toBe(1850);
  });

  it("en producción no lee planillas de ejemplo ni archivos locales", async () => {
    const r = await sincronizarFuente(db, "altas", crearLector({ desarrollo: false }), { forzar: true });
    expect(r.estado).toBe("error");
    expect(await contar("movimientos", "tipo = 'alta'")).toBe(403);
  });

  it("no lee archivos fuera de .local/fuentes", async () => {
    await db.query("update fuentes set planillas = $2 where id = $1", ["altas", ["local:../../package.json"]]);
    const r = await sincronizarFuente(db, "altas", crearLector({ desarrollo: true }));
    expect(r.estado).toBe("error");
    expect(r.mensaje).toMatch(/\.xlsx/);
  });

  it("una fuente sin planillas o pausada no se lee", async () => {
    await db.query("update fuentes set activa = false where id = 'censo'");
    expect((await sincronizarFuente(db, "censo", crearLector({ desarrollo: true }))).estado).toBe("sin-configurar");
  });
});
