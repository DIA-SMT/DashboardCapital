import "server-only";
import { after } from "next/server";
import { conBase } from "@/lib/db";
import { entorno } from "@/lib/entorno";
import type { DependenciasChat } from "./chat";
import { serviciosDeLaApp } from "./datos";
import type { ConexionModelo } from "./openrouter";
import { registrarConsulta, type DatosConsulta } from "./registro";
import { armarReporte, enviarReporte } from "./reporte";
import type { DependenciasTope } from "./tope";

/**
 * Migue con lo de la app puesto: el entorno, la base y las consultas del tablero. Lo importan la
 * ruta del chat y la acción de los informes. Nada se resuelve al importar.
 */

/** El secreto del HMAC del tope: el de las sesiones (en desarrollo, uno fijo). */
const secretoTope = () => entorno.SESSION_SECRET ?? "tablero-capital-secreto-de-desarrollo-local-no-usar";

export function conexionModelo(): ConexionModelo {
  return {
    clave: entorno.OPENROUTER_API_KEY ?? null,
    modelo: entorno.OPENROUTER_MODEL,
    url: entorno.OPENROUTER_URL,
    referer: entorno.APP_URL ? new URL(entorno.APP_URL).origin : null,
  };
}

export function dependenciasTope(): DependenciasTope {
  return { enTransaccion: conBase, secreto: secretoTope(), topes: { persona: entorno.MIGUE_TOPE_PERSONA, global: entorno.MIGUE_TOPE_GLOBAL } };
}

export function dependenciasChat(): DependenciasChat {
  return { conexion: conexionModelo(), tope: dependenciasTope(), servicios: serviciosDeLaApp };
}

/** El registro (consultas_migue). Nunca tira. */
export function registrar(datos: DatosConsulta): Promise<void> {
  return registrarConsulta(conBase, datos);
}

/** El reporte al tablero de Migues, después de contestar. Sin MIGUE_API_KEY y MIGUE_DASHBOARD_URL, nada. */
export function reportarAlTablero(resuelta: boolean, empezo: Date): void {
  if (!entorno.MIGUE_API_KEY || !entorno.MIGUE_DASHBOARD_URL) return;
  const config = { clave: entorno.MIGUE_API_KEY, url: entorno.MIGUE_DASHBOARD_URL.replace(/\/+$/, "") };
  const tarea = () => enviarReporte(armarReporte({ resuelta, empezo }), config);
  try {
    after(tarea);
  } catch {
    // Fuera del contexto de un pedido after() no está: se manda igual, sin esperar (nunca tira).
    void tarea();
  }
}
