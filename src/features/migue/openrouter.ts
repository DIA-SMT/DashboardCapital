import { log, resumenError } from "@/lib/log";
import { LARGO_TURNO, TURNOS_DE_MEMORIA, type Turno } from "./limites";

/**
 * El único lugar que habla con el modelo, vía OpenRouter (estándar DIA 05 §3; copia de CementerIA
 * src/lib/migue/openrouter.ts):
 *
 *  · `fetch` y no el SDK: lo que no está instalado no se importa por accidente desde el cliente.
 *  · `openai/gpt-4o-mini` por defecto (OPENROUTER_MODEL), temperatura 0,2 y sin streaming.
 *  · `provider.data_collection: "deny"`: solo proveedores que no guardan ni entrenan con lo que
 *    reciben. Es un organismo público.
 *  · `HTTP-Referer` (APP_URL) y `X-Title`, para atribuir el tráfico en el panel de OpenRouter.
 *
 * **Nunca tira.** Devuelve `null` si no se pudo (sin clave, error de red, tiempo agotado, respuesta
 * rara) y el llamador contesta sin modelo. El log dice el estado y nunca el texto.
 *
 * Sin `server-only` para probarlo con un `fetch` falso; la clave llega en `ConexionModelo`, que
 * arma src/features/migue/servidor.ts.
 */

/** El chat: si OpenRouter no contestó en este tiempo, se corta. */
export const TIMEOUT_MS = 12_000;

export interface LlamadaHerramienta {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type MensajeModelo =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: LlamadaHerramienta[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** Esquema estricto: todas las propiedades en `required` y `additionalProperties: false`. */
export interface DefinicionHerramienta {
  type: "function";
  function: {
    name: string;
    description: string;
    strict: true;
    parameters: { type: "object"; properties: Record<string, unknown>; required: string[]; additionalProperties: false };
  };
}

export interface ConexionModelo {
  clave: string | null;
  modelo: string;
  url: string;
  /** El origen de la app (APP_URL), para el encabezado HTTP-Referer. */
  referer: string | null;
  /** Para las pruebas; por defecto, el `fetch` global. */
  fetch?: typeof fetch;
}

export interface RespuestaModelo {
  contenido: string | null;
  llamadas: LlamadaHerramienta[];
  /** El modelo que contestó (el que informa OpenRouter, o el pedido). */
  modelo: string;
  tokensEntrada: number | null;
  tokensSalida: number | null;
}

/** Los mensajes de sistema, los turnos anteriores (acotados) y la pregunta, en el formato de chat. */
export function armarMensajes(sistema: readonly string[], historial: readonly Turno[], pregunta: string): MensajeModelo[] {
  return [
    ...sistema.map((content) => ({ role: "system" as const, content })),
    ...historial.slice(-TURNOS_DE_MEMORIA).map((t) =>
      t.rol === "usuario" ? { role: "user" as const, content: t.texto.slice(0, LARGO_TURNO) } : { role: "assistant" as const, content: t.texto.slice(0, LARGO_TURNO) },
    ),
    { role: "user", content: pregunta },
  ];
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) && valor >= 0 ? Math.round(valor) : null;
}

function esLlamada(valor: unknown): valor is LlamadaHerramienta {
  if (typeof valor !== "object" || valor === null) return false;
  const v = valor as { id?: unknown; function?: { name?: unknown; arguments?: unknown } };
  return typeof v.id === "string" && typeof v.function?.name === "string" && typeof (v.function.arguments ?? "") === "string";
}

/** Un pedido al modelo. `herramientas` solo en el chat; el informe le pasa los datos ya armados. */
export async function pedirAlModelo(
  conexion: ConexionModelo,
  pedido: { mensajes: MensajeModelo[]; herramientas?: DefinicionHerramienta[]; maxTokens: number; timeoutMs?: number },
): Promise<RespuestaModelo | null> {
  if (!conexion.clave) return null;
  const enviar = conexion.fetch ?? fetch;
  try {
    const res = await enviar(conexion.url, {
      method: "POST",
      signal: AbortSignal.timeout(pedido.timeoutMs ?? TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${conexion.clave}`,
        "Content-Type": "application/json",
        ...(conexion.referer ? { "HTTP-Referer": conexion.referer } : {}),
        "X-Title": "Tablero de Capital Humano",
      },
      body: JSON.stringify({
        model: conexion.modelo,
        max_tokens: pedido.maxTokens,
        temperature: 0.2,
        stream: false,
        provider: { data_collection: "deny" },
        messages: pedido.mensajes,
        ...(pedido.herramientas?.length ? { tools: pedido.herramientas, tool_choice: "auto" } : {}),
      }),
    });
    if (!res.ok) {
      log("migue.modelo_rechazo", { estado: res.status });
      return null;
    }
    const datos = (await res.json().catch(() => null)) as {
      model?: unknown;
      choices?: Array<{ message?: { content?: unknown; tool_calls?: unknown } }>;
      usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
    } | null;
    const mensaje = datos?.choices?.[0]?.message;
    if (!mensaje) {
      log("migue.modelo_respuesta_rara", { estado: res.status });
      return null;
    }
    const contenido = typeof mensaje.content === "string" && mensaje.content.trim() ? mensaje.content : null;
    const llamadas = Array.isArray(mensaje.tool_calls) ? mensaje.tool_calls.filter(esLlamada) : [];
    if (contenido === null && llamadas.length === 0) {
      log("migue.modelo_respuesta_vacia", { estado: res.status });
      return null;
    }
    return {
      contenido,
      llamadas: llamadas.map((l) => ({ id: l.id, type: "function", function: { name: l.function.name, arguments: l.function.arguments ?? "" } })),
      modelo: typeof datos?.model === "string" && datos.model ? datos.model.slice(0, 100) : conexion.modelo,
      tokensEntrada: numero(datos?.usage?.prompt_tokens),
      tokensSalida: numero(datos?.usage?.completion_tokens),
    };
  } catch (error) {
    log("migue.modelo_sin_respuesta", { error: resumenError(error) });
    return null;
  }
}
