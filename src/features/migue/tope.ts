import { createHmac } from "node:crypto";
import type { Consulta } from "@/lib/db";
import { log, resumenError } from "@/lib/log";

/**
 * El tope de consultas AL MODELO, por persona y por hora, y uno global (estándar DIA 05 §5, como
 * CementerIA src/lib/migue/tope.ts). Es un techo de gasto, no una barrera de seguridad:
 *
 * - **Persona**: el usuario, como HMAC con SESSION_SECRET. La tabla no dice quién preguntó.
 * - **Atómico**: incrementa primero y pregunta después, en una sola sentencia. Al revés, dos
 *   pedidos simultáneos leen el mismo número y pasan los dos.
 * - **Pasarse no rompe a Migue**: contesta sin modelo.
 * - Si la base no responde, deja pasar (y lo anota).
 */

export interface Topes {
  persona: number;
  global: number;
}

export interface EstadoTope {
  permitido: boolean;
  motivo?: "persona" | "global";
}

/** El HMAC del usuario, en base64url y recortado a 32 caracteres (el CHECK de consumo_migue). */
export function claveDeConsumo(secreto: string, usuarioId: string): string {
  return createHmac("sha256", secreto).update(`migue:usuario:${usuarioId}`).digest("base64url").slice(0, 32);
}

/** El comienzo de la hora en curso. */
export function ventanaDe(ahora: Date): Date {
  const d = new Date(ahora);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

/** La decisión, dado lo que ya se contó (incluida esta consulta). Pura. */
export function decidirTope(cuenta: { persona: number; global: number }, topes: Topes): EstadoTope {
  if (cuenta.persona > topes.persona) return { permitido: false, motivo: "persona" };
  if (cuenta.global > topes.global) return { permitido: false, motivo: "global" };
  return { permitido: true };
}

export interface DependenciasTope {
  /** Corre `fn` en una transacción (conBase en la app; PGlite en las pruebas). */
  enTransaccion: <R>(fn: (q: Consulta) => Promise<R>) => Promise<R>;
  secreto: string;
  topes: Topes;
  ahora?: () => Date;
}

/** Cuenta una consulta al modelo y dice si estaba permitida. Con la base caída, permitida. */
export async function contarConsulta(deps: DependenciasTope, usuarioId: string): Promise<EstadoTope> {
  const ventana = ventanaDe(deps.ahora?.() ?? new Date());
  const clave = claveDeConsumo(deps.secreto, usuarioId);
  try {
    const cuenta = await deps.enTransaccion(async (q) => {
      const [fila] = await q<{ consultas: number }>(
        `insert into consumo_migue (clave, ventana, consultas) values ($1, $2::timestamptz, 1)
         on conflict (clave, ventana) do update set consultas = consumo_migue.consultas + 1
         returning consultas`,
        [clave, ventana.toISOString()],
      );
      const persona = Number(fila?.consultas ?? 1);
      if (persona > deps.topes.persona) return { persona, global: 0 };
      const [total] = await q<{ total: number }>("select coalesce(sum(consultas), 0)::int as total from consumo_migue where ventana = $1::timestamptz", [
        ventana.toISOString(),
      ]);
      return { persona, global: Number(total?.total ?? 0) };
    });
    return decidirTope(cuenta, deps.topes);
  } catch (error) {
    log("migue.tope_sin_base", { error: resumenError(error) });
    return { permitido: true };
  }
}
