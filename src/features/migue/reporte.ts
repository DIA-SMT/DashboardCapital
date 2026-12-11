import { randomUUID } from "node:crypto";
import { log } from "@/lib/log";

/**
 * El reporte de cada consulta al tablero de Migues de la Dirección de IA (organizacionDIA,
 * estándar DIA 05 §8; copia de CementerIA src/lib/migue/reporte.ts).
 *
 * - **Apagado** sin MIGUE_API_KEY o sin MIGUE_DASHBOARD_URL (van juntas, las valida entorno.ts).
 * - **Solo cuatro campos**: un id al azar, `started_at`, el canal y el resultado. Nada de la
 *   pregunta, la respuesta ni el usuario.
 * - **Nunca demora ni rompe la respuesta**: va con `after()`, con 3 s como mucho.
 */

const TIEMPO_MAXIMO_MS = 3000;

export interface ConfigTablero {
  clave: string;
  url: string;
}

export interface ReporteMigue {
  conversation_id: string;
  started_at: string;
  channel: "App";
  outcome: "resuelta" | "sin_respuesta";
}

/** El tablero de Capital Humano es interno: siempre «App». */
export function armarReporte(d: { resuelta: boolean; empezo: Date }, id: string = randomUUID()): ReporteMigue {
  return { conversation_id: id, started_at: d.empezo.toISOString(), channel: "App", outcome: d.resuelta ? "resuelta" : "sin_respuesta" };
}

/** Manda el reporte. Nunca tira. */
export async function enviarReporte(reporte: ReporteMigue, config: ConfigTablero, enviar: typeof fetch = fetch, tiempoMaximoMs = TIEMPO_MAXIMO_MS): Promise<void> {
  try {
    const respuesta = await enviar(`${config.url}/api/migue/conversaciones`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ conversations: [reporte] }),
      signal: AbortSignal.timeout(tiempoMaximoMs),
    });
    if (!respuesta.ok) {
      log("migue.tablero_rechazo", { estado: respuesta.status });
      return;
    }
    // El tablero responde 200 aunque descarte la fila: el motivo viene en "rejected".
    const cuerpo = (await respuesta.json().catch(() => null)) as { rejected?: Array<{ error?: string }> } | null;
    if (Array.isArray(cuerpo?.rejected) && cuerpo.rejected.length > 0) {
      log("migue.tablero_descarto", { motivo: String(cuerpo.rejected[0]?.error ?? "sin motivo").slice(0, 120) });
    }
  } catch (error) {
    log("migue.tablero_sin_respuesta", { error: error instanceof Error ? error.name : typeof error });
  }
}
