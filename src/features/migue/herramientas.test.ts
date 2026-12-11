import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { CAMPOS_PERMITIDOS, DEFINICIONES, ejecutarHerramienta, interpretarLlamada, NOMBRES_HERRAMIENTAS, resolverSecretaria, soloCamposPermitidos, type ServiciosHerramientas } from "./herramientas";

const llamada = (nombre: string, args: unknown) => ({ id: "x", type: "function" as const, function: { name: nombre, arguments: typeof args === "string" ? args : JSON.stringify(args) } });

describe("la lista cerrada de campos", () => {
  it("ningún dato de un agente sale, en ningún nivel", () => {
    const sucio = {
      total: 10,
      legajo: 1234,
      nombre: "Ana Pérez",
      cuil: "20-12345678-3",
      porSecretaria: [{ etiqueta: "Salud", cantidad: 3, legajos: [1, 2, 3], domicilio: "Calle 1" }],
      comparacion: { altas: 1, bajas: 2, detalle: [{ legajo: 9 }] },
      fecha: new Date(),
    };
    expect(soloCamposPermitidos(sucio)).toEqual({ total: 10, porSecretaria: [{ etiqueta: "Salud", cantidad: 3 }], comparacion: { altas: 1, bajas: 2 } });
  });

  it("no tiene claves de datos personales", () => {
    for (const prohibida of ["legajo", "legajos", "nombre", "apellido", "cuil", "dni", "documento", "domicilio", "telefono", "correo", "sueldo"]) {
      expect(CAMPOS_PERMITIDOS.has(prohibida)).toBe(false);
    }
  });
});

describe("las definiciones", () => {
  it("son estrictas: todas las propiedades son obligatorias", () => {
    for (const d of DEFINICIONES) {
      expect(d.function.strict).toBe(true);
      expect(d.function.parameters.additionalProperties).toBe(false);
      expect([...d.function.parameters.required].sort()).toEqual(Object.keys(d.function.parameters.properties).sort());
    }
    expect(DEFINICIONES.map((d) => d.function.name).sort()).toEqual([...NOMBRES_HERRAMIENTAS].sort());
  });

  it("coinciden con las que acepta consultas_migue en la base", () => {
    const sql = fs.readFileSync("supabase/migrations/20261211120000_migue.sql", "utf8");
    const lista = /herramientas <@ array\[([^\]]+)\]/.exec(sql)?.[1] ?? "";
    expect(lista.match(/'([a-z_]+)'/g)?.map((s) => s.replace(/'/g, "")).sort()).toEqual([...NOMBRES_HERRAMIENTAS].sort());
  });
});

describe("interpretarLlamada", () => {
  it("acepta los argumentos válidos, con vacío como «todos»", () => {
    expect(interpretarLlamada(llamada("nomina", { corte: "", secretaria: "", convenio: "todos" }))).toEqual({
      ok: true,
      id: "x",
      nombre: "nomina",
      argumentos: { corte: null, secretaria: null, convenio: null },
    });
    expect(interpretarLlamada(llamada("auditorias", { anio: "2025", secretaria: "Salud" }))).toMatchObject({ ok: true, argumentos: { anio: 2025, secretaria: "Salud" } });
  });

  it.each([
    ["borrar_todo", {}],
    ["nomina", "{no es json"],
    ["nomina", { corte: "ayer", secretaria: "", convenio: "todos" }],
    ["nomina", { corte: "", secretaria: "", convenio: "INVENTADO" }],
    ["altas_y_bajas", { anio: "dos mil", secretaria: "" }],
    ["como_se_usa", { tema: "" }],
  ])("rechaza %s %j con un error para el modelo", (nombre, args) => {
    const r = interpretarLlamada(llamada(nombre, args));
    expect(r.ok).toBe(false);
  });
});

describe("resolverSecretaria", () => {
  const existentes = ["SECRETARIA DE SALUD", "SECRETARIA DE GOBIERNO", "SECRETARIA DE SALUD MENTAL", "INTENDENCIA"];
  it.each([
    ["Secretaría de Salud", "SECRETARIA DE SALUD"],
    ["salud", "SECRETARIA DE SALUD"],
    ["gobierno", "SECRETARIA DE GOBIERNO"],
    ["Intendencia", "INTENDENCIA"],
    ["salud mental", "SECRETARIA DE SALUD MENTAL"],
  ])("%j → %j", (pedida, esperada) => {
    expect(resolverSecretaria(pedida, existentes)).toBe(esperada);
  });

  it("null si no existe o es ambigua", () => {
    expect(resolverSecretaria("cultura", existentes)).toBeNull();
    expect(resolverSecretaria("secretaria", existentes)).toBeNull();
  });
});

describe("ejecutarHerramienta", () => {
  const servicios: ServiciosHerramientas = {
    catalogo: async () => ({ cortes: ["2026-12-11"], legajo: 1 }),
    nomina: async () => {
      throw new Error("la base se cayó con datos: legajo 1234");
    },
    evolucionNomina: async () => ({}),
    altasYBajas: async () => ({}),
    auditorias: async () => ({}),
  };

  it("filtra la salida y convierte una falla en un error amable", async () => {
    expect(await ejecutarHerramienta(interpretarLlamada(llamada("catalogo", {})), servicios)).toEqual({ datos: { cortes: ["2026-12-11"] } });
    const r = await ejecutarHerramienta(interpretarLlamada(llamada("nomina", { corte: "", secretaria: "", convenio: "todos" })), servicios);
    expect(r.datos).toEqual({ error: "No pude consultar eso ahora. Probá de nuevo en un rato." });
  });

  it("la guía contesta cómo se usa", async () => {
    const r = await ejecutarHerramienta(interpretarLlamada(llamada("como_se_usa", { tema: "qué es un corte" })), servicios);
    expect(JSON.stringify(r.datos)).toMatch(/foto de la nómina/);
  });
});
