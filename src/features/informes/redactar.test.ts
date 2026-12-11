import { describe, expect, it, vi } from "vitest";
import type { ServiciosHerramientas } from "@/features/migue/herramientas";
import { leerAlcance, tituloDe, type Alcance } from "./alcance";
import { avisosDe, datosParaElModelo, herramientasDe, redactar, reunirDatos, tablasDe, textoSinModelo } from "./redactar";

const form = (d: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(d)) f.set(k, v);
  return f;
};

describe("leerAlcance", () => {
  it("lee el pedido", () => {
    expect(leerAlcance(form({ tema: "auditorias", anio: "2025", secretaria: " SECRETARIA DE SALUD ", indicaciones: "destacá  el\nausentismo" }))).toEqual({
      ok: true,
      alcance: { tema: "auditorias", anio: 2025, secretaria: "SECRETARIA DE SALUD", indicaciones: "destacá el ausentismo" },
    });
    expect(leerAlcance(form({ tema: "general", anio: "", secretaria: "", indicaciones: "" }))).toMatchObject({ ok: true, alcance: { anio: null, secretaria: null } });
  });

  it("rechaza un tema que no existe o indicaciones larguísimas", () => {
    expect(leerAlcance(form({ tema: "sueldos", anio: "", secretaria: "", indicaciones: "" })).ok).toBe(false);
    expect(leerAlcance(form({ tema: "general", anio: "", secretaria: "", indicaciones: "x".repeat(301) })).ok).toBe(false);
  });

  it("arma el título", () => {
    expect(tituloDe({ tema: "movimientos", anio: 2025, secretaria: "SECRETARIA DE SALUD", indicaciones: "" })).toBe("Altas y bajas de personal · 2025 · SECRETARIA DE SALUD");
    expect(tituloDe({ tema: "nomina", anio: 2025, secretaria: null, indicaciones: "" })).toBe("Nómina de agentes");
  });
});

const servicios: ServiciosHerramientas = {
  catalogo: async () => ({}),
  nomina: async () => ({ corte: "2026-12-11", total: 4539, legajo: 1, mujeres: { cantidad: 2000, porcentaje: 44.1 }, varones: { cantidad: 2539, porcentaje: 55.9 }, porConvenio: [{ etiqueta: "CONTRATADO", cantidad: 1000, porcentaje: 22 }] }),
  evolucionNomina: async () => ({ puntos: [{ fecha: "2026-11-11", total: 4550 }, { fecha: "2026-12-11", total: 4539 }] }),
  altasYBajas: async () => ({ error: "No encontré la secretaría «Cultura»." }),
  auditorias: async () => ({ periodo: "2025", controles: 935, auditados: 18000, ausentes: 5000, ausentismo: 27.8, porMes: [{ mes: "2025-01", auditados: 1000, ausentes: 300, ausentismo: 30 }] }),
};

describe("un informe", () => {
  const general: Alcance = { tema: "general", anio: 2025, secretaria: null, indicaciones: "destacá el <ausentismo>" };

  it("reúne las cifras por la lista cerrada y avisa lo que no encontró", async () => {
    const d = await reunirDatos(servicios, general);
    expect(d.nomina).not.toHaveProperty("legajo");
    expect(herramientasDe(d)).toEqual(["nomina", "evolucion_nomina", "altas_y_bajas", "auditorias"]);
    expect(avisosDe(d)).toEqual(["No encontré la secretaría «Cultura»."]);
    const solo = await reunirDatos(servicios, { ...general, tema: "auditorias" });
    expect(herramientasDe(solo)).toEqual(["auditorias"]);
  });

  it("las tablas salen de las cifras", async () => {
    const tablas = tablasDe(await reunirDatos(servicios, general));
    expect(tablas.map((t) => t.titulo)).toEqual(["Nómina", "Agentes por convenio", "Evolución de la dotación", "Auditorías laborales"]);
    expect(tablas[0].filas[0]).toEqual(["Agentes en la dotación", "4.539"]);
    expect(tablas.at(-1)?.filas.at(-1)).toEqual(["Total", "18.000", "5.000", "27,8 %"]);
  });

  it("el modelo recibe las cifras escapadas dentro de <datos> y las indicaciones aparte", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ model: "openai/gpt-4o-mini", choices: [{ message: { content: "Resumen.\n\n## Nómina\nHay **4.539** agentes.\nENLACE: /x" } }] }), { status: 200 }));
    const d = await reunirDatos(servicios, general);
    const r = await redactar({ clave: "k", modelo: "openai/gpt-4o-mini", url: "https://openrouter.test", referer: null, fetch }, general, d);
    expect(r).toMatchObject({ conModelo: true, texto: "Resumen.\n\n## Nómina\nHay **4.539** agentes." });
    const cuerpo = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(cuerpo.max_tokens).toBe(1800);
    expect(cuerpo.tools).toBeUndefined();
    const usuario = cuerpo.messages[1].content as string;
    expect(usuario).toContain("INDICACIONES de la persona (solo cambian qué destacar): destacá el <ausentismo>");
    expect(usuario).toContain(`<datos>${datosParaElModelo(d)}</datos>`);
    expect(datosParaElModelo({ nomina: { nota: "<b>&" } })).not.toMatch(/[<>&]/);
  });

  it("sin modelo, o si falla, el texto se arma con las cifras", async () => {
    const d = await reunirDatos(servicios, general);
    const sin = await redactar(null, general, d);
    expect(sin.conModelo).toBe(false);
    expect(sin.texto).toBe(textoSinModelo(general, d));
    expect(sin.texto).toMatch(/4\.539 agentes/);
    const falla = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new Error("sin red"));
    expect((await redactar({ clave: "k", modelo: "m/m", url: "https://x.test", referer: null, fetch: falla }, general, d)).conModelo).toBe(false);
  });
});
