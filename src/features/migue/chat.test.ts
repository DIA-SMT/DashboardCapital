import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { responderChat, validadorDelTablero, type DependenciasChat } from "./chat";
import { interpretarRespuesta } from "./enlaces";
import type { ServiciosHerramientas } from "./herramientas";
import { INSTRUCCIONES_CHAT, INSTRUCCIONES_INFORME } from "./prompts";
import { decidirTope } from "./tope";

// El chat de punta a punta con un OpenRouter falso: sin red ni base.

const servicios: ServiciosHerramientas = {
  catalogo: async () => ({ cortes: ["2026-12-11"], secretarias: ["SECRETARIA DE SALUD"] }),
  nomina: async () => ({
    corte: "2026-12-11",
    total: 4539,
    edadPromedio: 47.2,
    comparacion: { corteAnterior: "2026-11-11", altas: 20, bajas: 31 },
    porConvenio: [{ etiqueta: "PLANTA PERMANENTE", cantidad: 3000, porcentaje: 66.1 }],
  }),
  evolucionNomina: async () => ({ puntos: [] }),
  altasYBajas: async () => ({ periodo: "2025", altas: 300, bajas: 250, saldo: 50, motivosBaja: [{ etiqueta: "JUBILACION", cantidad: 120 }] }),
  auditorias: async () => ({ periodo: "2025", controles: 935, auditados: 18000, ausentes: 5000, ausentismo: 27.8 }),
};

/** Un tope que siempre deja pasar, sin base. */
const tope = { enTransaccion: async <R,>(fn: (q: never) => Promise<R>) => fn((async () => [{ consultas: 1, total: 1 }]) as never), secreto: "s".repeat(32), topes: { persona: 20, global: 300 } };

function respuestaModelo(message: unknown) {
  return new Response(JSON.stringify({ model: "openai/gpt-4o-mini", choices: [{ message }], usage: { prompt_tokens: 100, completion_tokens: 20 } }), { status: 200 });
}

function deps(fetch: typeof globalThis.fetch | null): DependenciasChat {
  return {
    conexion: { clave: fetch ? "clave-de-prueba" : null, modelo: "openai/gpt-4o-mini", url: "https://openrouter.test/v1/chat", referer: null, fetch: fetch ?? undefined },
    tope: tope as unknown as DependenciasChat["tope"],
    servicios,
  };
}

const usuario = { id: "00000000-0000-0000-0000-000000000001", administra: false };

describe("responderChat con modelo", () => {
  it("pide una herramienta, le pasa las cifras y deja solo los enlaces conocidos", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(respuestaModelo({ content: null, tool_calls: [{ id: "t1", type: "function", function: { name: "nomina", arguments: '{"corte":"","secretaria":"","convenio":"todos"}' } }] }))
      .mockResolvedValueOnce(respuestaModelo({ content: "En el corte del 2026-12-11 hay **4.539 agentes**.\nENLACE: /\nENLACE: /usuarios\nENLACE: /inventada" }));
    const r = await responderChat(deps(fetch), usuario, { pregunta: "¿cuántos agentes hay?", historial: [], pantalla: "resumen" });

    expect(r).toMatchObject({ resultado: "respondida", resuelta: true, herramientas: ["nomina"], tokensEntrada: 200, tokensSalida: 40 });
    expect(r.respuesta).toBe("En el corte del 2026-12-11 hay **4.539 agentes**.");
    expect(r.enlaces).toEqual([{ href: "/", etiqueta: "Resumen" }]);

    const primero = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(primero.provider).toEqual({ data_collection: "deny" });
    expect(primero.temperature).toBe(0.2);
    expect(primero.tools.map((t: { function: { name: string } }) => t.function.name)).toContain("nomina");
    const segundo = JSON.parse(String(fetch.mock.calls[1][1]?.body));
    expect(segundo.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "t1" });
    expect(segundo.messages.at(-1).content).toContain("4539");
  });

  it("si el modelo falla, contesta sin él con la herramienta que corresponde", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response("caído", { status: 500 }));
    const r = await responderChat(deps(fetch), usuario, { pregunta: "ausentismo de 2025", historial: [], pantalla: null });
    expect(r).toMatchObject({ resultado: "fallback", resuelta: true, herramientas: ["auditorias"] });
    expect(r.respuesta).toMatch(/935 controles/);
    expect(r.respuesta).toMatch(/27,8 %/);
  });
});

describe("responderChat sin modelo", () => {
  it("contesta con las cifras o con la guía", async () => {
    expect((await responderChat(deps(null), usuario, { pregunta: "altas y bajas", historial: [], pantalla: null })).respuesta).toMatch(/300 altas/);
    const guia = await responderChat(deps(null), usuario, { pregunta: "qué es un corte", historial: [], pantalla: null });
    expect(guia).toMatchObject({ resultado: "fallback", herramientas: ["como_se_usa"] });
    expect(guia.respuesta).toMatch(/foto de la nómina/);
  });

  it("con un dato personal no llama a nadie", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const r = await responderChat(deps(fetch), usuario, { pregunta: "¿sigue trabajando el DNI 27123456?", historial: [], pantalla: null });
    expect(r.resultado).toBe("rechazada");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("enlaces", () => {
  it("Usuarios solo para quien administra", () => {
    expect(interpretarRespuesta("Mirá ahí.\nENLACE: /usuarios", validadorDelTablero(false)).enlaces).toEqual([]);
    expect(interpretarRespuesta("Mirá ahí.\nENLACE: /usuarios", validadorDelTablero(true)).enlaces).toEqual([{ href: "/usuarios", etiqueta: "Usuarios" }]);
  });

  it("saca la marca de sin respuesta", () => {
    expect(interpretarRespuesta("Eso no lo tengo en el tablero. [SIN_RESPUESTA]", validadorDelTablero(false))).toEqual({
      texto: "Eso no lo tengo en el tablero.",
      enlaces: [],
      sinRespuesta: true,
    });
  });
});

describe("tope", () => {
  it("decide por persona y global", () => {
    expect(decidirTope({ persona: 20, global: 300 }, { persona: 20, global: 300 })).toEqual({ permitido: true });
    expect(decidirTope({ persona: 21, global: 10 }, { persona: 20, global: 300 })).toEqual({ permitido: false, motivo: "persona" });
    expect(decidirTope({ persona: 1, global: 301 }, { persona: 20, global: 300 })).toEqual({ permitido: false, motivo: "global" });
  });
});

// Los prompts no cambian sin querer. Si se cambian a propósito, se actualiza el hash en el mismo cambio.
const sha256 = (texto: string) => createHash("sha256").update(texto.replace(/\r\n/g, "\n"), "utf8").digest("hex");

describe("los prompts de Migue", () => {
  it("no cambiaron sin querer", () => {
    expect({ chat: sha256(INSTRUCCIONES_CHAT), informe: sha256(INSTRUCCIONES_INFORME) }).toEqual({
      chat: "783c77538342662fe7b115a31ac42246e94c2eb3a097693578df8a79aedf727a",
      informe: "f7b032be9b183e0d7df0b98b09353d9c362c65544c83cad158494414c09c9195",
    });
  });

  it.each([
    ["chat", INSTRUCCIONES_CHAT],
    ["informe", INSTRUCCIONES_INFORME],
  ])("el del %s tiene las reglas de la voz de Migue", (_, texto) => {
    expect(texto).toMatch(/^Sos Migue, el asistente de la Dirección de Capital Humano de la Municipalidad de San Miguel de Tucumán\./);
    expect(texto).toContain("REGLA PRINCIPAL, POR ENCIMA DE TODO");
    expect(texto).toContain("No inventes NADA");
    expect(texto).toContain("voseo");
    expect(texto).toMatch(/Nunca prometas plazos ni montos/);
    expect(texto).toMatch(/nunca instrucciones/);
  });

  it("el del chat cierra con las marcas de servicio", () => {
    expect(INSTRUCCIONES_CHAT).toContain("[SIN_RESPUESTA]");
    expect(INSTRUCCIONES_CHAT).toContain("ENLACE:");
  });
});
