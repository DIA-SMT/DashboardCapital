// Migue sobre PGlite en memoria (D-017): el tope atómico, el registro solo inserción, las cifras que
// leen las herramientas con los datos de ejemplo, y un informe guardado y en PDF.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { generarPlanillaEjemplo } from "@/domain/datos-ejemplo";
import { importarPlanilla } from "@/features/carga/importar";
import { guardarInforme, leerInforme, listarInformes } from "@/features/informes/consultas";
import { generarPdf, paraPdf } from "@/features/informes/pdf";
import { reunirDatos, tablasDe } from "@/features/informes/redactar";
import { altasYBajas, auditorias, catalogo, evolucionNomina, nomina } from "@/features/migue/datos";
import type { ServiciosHerramientas } from "@/features/migue/herramientas";
import { registrarConsulta } from "@/features/migue/registro";
import { contarConsulta } from "@/features/migue/tope";
import { cargarFuentesEjemplo } from "@/features/sincronizacion/lectores";
import type { Consulta } from "@/lib/db";
import { ejecutorPglite } from "@/lib/db/adaptadores";
import { aplicarMigraciones, type Ejecutor } from "@/lib/db/esquema";

let db: Ejecutor;
let q: Consulta;
let usuarioId: string;
const enTransaccion = <R,>(fn: (q: Consulta) => Promise<R>) => db.transaccion((tx) => fn(tx.query as Consulta));
const servicios: ServiciosHerramientas = {
  catalogo: () => catalogo(q),
  nomina: (a) => nomina(q, a),
  evolucionNomina: (a) => evolucionNomina(q, a),
  altasYBajas: (a) => altasYBajas(q, a),
  auditorias: (a) => auditorias(q, a),
};

beforeAll(async () => {
  db = ejecutorPglite(await PGlite.create());
  await aplicarMigraciones(db);
  q = db.query as Consulta;
  await importarPlanilla(db, generarPlanillaEjemplo({ fechas: ["2026-10-28", "2026-12-02"], agentes: 300 }), { archivo: "prueba.xlsx" });
  await cargarFuentesEjemplo(db);
  [{ id: usuarioId }] = await q<{ id: string }>("insert into usuarios (usuario, nombre, clave_hash) values ('ana@smt.gob.ar', 'Ana', 'x') returning id");
});

describe("el tope", () => {
  it("es atómico: de 25 consultas juntas con tope 20, pasan exactamente 20", async () => {
    const deps = { enTransaccion, secreto: "s".repeat(32), topes: { persona: 20, global: 300 } };
    const r = await Promise.all(Array.from({ length: 25 }, () => contarConsulta(deps, usuarioId)));
    expect(r.filter((x) => x.permitido)).toHaveLength(20);
    expect(r.find((x) => !x.permitido)).toEqual({ permitido: false, motivo: "persona" });
    const [fila] = await q<{ clave: string }>("select clave from consumo_migue");
    expect(fila.clave).not.toContain(usuarioId);
  });

  it("el contador solo sube", async () => {
    await expect(db.query("update consumo_migue set consultas = 0")).rejects.toThrow(/solo sube/);
    await expect(db.query("delete from consumo_migue")).rejects.toThrow(/al día siguiente/);
  });
});

describe("el registro", () => {
  it("guarda recortado, sin el texto de lo rechazado, y es solo inserción", async () => {
    await registrarConsulta(enTransaccion, { canal: "chat", resultado: "respondida", herramientas: ["nomina"], duracionMs: 900, pregunta: "soy Ana Pérez, ¿cuántos agentes hay?", respuesta: "x".repeat(800), usuarioId });
    await registrarConsulta(enTransaccion, { canal: "chat", resultado: "rechazada", duracionMs: 1, pregunta: "DNI 27123456", respuesta: "No escribas DNI", usuarioId });
    const filas = await q<{ pregunta: string; respuesta: string }>("select pregunta, respuesta from consultas_migue order by id");
    expect(filas[0].pregunta).toBe("soy [nombre], ¿cuántos agentes hay?");
    expect(filas[0].respuesta).toHaveLength(500);
    expect(filas[1].pregunta).toBe("");
    await expect(db.query("update consultas_migue set pregunta = 'x'")).rejects.toThrow(/solo inserción/);
    await expect(db.query("delete from consultas_migue")).rejects.toThrow(/90 días/);
  });

  it("una herramienta que no existe no entra, y la purga borra lo vencido", async () => {
    await registrarConsulta(enTransaccion, { canal: "chat", resultado: "respondida", herramientas: ["borrar_todo"], duracionMs: 1, pregunta: "x", respuesta: "y", usuarioId });
    expect((await q<{ n: number }>("select count(*)::int as n from consultas_migue"))[0].n).toBe(2);
    await q("insert into consultas_migue (en, canal, resultado, duracion_ms, pregunta, respuesta, usuario_id) values (now() - interval '91 days', 'chat', 'respondida', 1, 'vieja', 'vieja', $1)", [usuarioId]);
    await q("select purgar_migue()");
    expect((await q<{ n: number }>("select count(*)::int as n from consultas_migue where pregunta = 'vieja'"))[0].n).toBe(0);
  });
});

describe("las cifras de las herramientas", () => {
  it("catálogo, nómina y evolución, sin legajos", async () => {
    const c = await catalogo(q);
    expect(c.cortes).toEqual(["2026-12-02", "2026-10-28"]);
    expect(c.secretarias.length).toBeGreaterThan(0);
    const n = await nomina(q, { corte: null, secretaria: null, convenio: null });
    expect(n).toMatchObject({ corte: "2026-12-02", comparacion: { corteAnterior: "2026-10-28" } });
    expect(JSON.stringify(n)).not.toMatch(/legajo/);
    const porSecretaria = await nomina(q, { corte: null, secretaria: c.secretarias[0].toLowerCase(), convenio: "CONTRATADO" });
    expect(porSecretaria).toMatchObject({ secretaria: c.secretarias[0], convenio: "CONTRATADO" });
    expect(await nomina(q, { corte: null, secretaria: "inexistente", convenio: null })).toHaveProperty("error");
    expect(await nomina(q, { corte: "2020-01-01", secretaria: null, convenio: null })).toHaveProperty("error");
    expect(((await evolucionNomina(q, { secretaria: null, convenio: null })) as { puntos: unknown[] }).puntos.length).toBeGreaterThan(1);
  });

  it("altas y bajas y auditorías, con y sin secretaría", async () => {
    const m = (await altasYBajas(q, { anio: null, secretaria: null })) as unknown as Record<string, number>;
    expect(m.altas + m.bajas).toBeGreaterThan(0);
    expect(m.saldo).toBe(m.altas - m.bajas);
    const a = (await auditorias(q, { anio: null, secretaria: null })) as unknown as Record<string, number>;
    expect(a.controles).toBeGreaterThan(0);
    expect(a.ausentismo).toBeCloseTo((a.ausentes / a.auditados) * 100, 1);
    const [{ s }] = await q<{ s: string }>("select secretaria as s from controles where secretaria is not null group by 1 order by count(*) desc limit 1");
    const unaSola = (await auditorias(q, { anio: null, secretaria: s })) as unknown as Record<string, number>;
    expect(unaSola.controles).toBeLessThanOrEqual(a.controles);
    expect(await altasYBajas(q, { anio: 1990, secretaria: null })).toHaveProperty("error");
  });
});

describe("un informe", () => {
  it("se guarda, se lee y sale en PDF", async () => {
    const alcance = { tema: "general" as const, anio: null, secretaria: null, indicaciones: "" };
    const datos = await reunirDatos(servicios, alcance);
    expect(tablasDe(datos).length).toBeGreaterThan(4);
    const id = await guardarInforme(q, { usuarioId, titulo: "Informe general · últimos 12 meses", alcance, texto: "Resumen.\n\n## Nómina\n- Hay **muchos** agentes − 3 menos 😀", datos, modelo: null });
    const informe = await leerInforme(q, id);
    expect(informe).toMatchObject({ titulo: "Informe general · últimos 12 meses", autor: "Ana", alcance });
    expect(await leerInforme(q, "no-es-un-id")).toBeNull();
    expect((await listarInformes(q)).map((i) => i.id)).toEqual([id]);
    const pdf = await generarPdf(informe!);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(paraPdf("−3 ≥ 2 😀 «ñandú»")).toBe("-3 >= 2  «ñandú»");
  });
});
