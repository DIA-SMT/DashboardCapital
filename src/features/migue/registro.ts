import type { Consulta } from "@/lib/db";
import { log, resumenError } from "@/lib/log";
import { LARGO_REGISTRO, recortar, taparNombresPresentados } from "./limites";

/**
 * El registro de lo que le preguntan a Migue (consultas_migue, estándar DIA 05 §7). Sirve para
 * mejorar las respuestas: cada `sin_respuesta` es algo que se busca y el tablero no cubre.
 *
 * - La pregunta y la respuesta van recortadas a 500 caracteres, con los nombres presentados
 *   tapados. Una pregunta con DNI, CUIL, teléfono o correo se anota sin el texto (`rechazada`).
 * - Solo inserción; 90 días y se borra sola (purgar_migue).
 * - **Nunca hace fallar la respuesta**: si el insert falla, se anota en el log y sigue.
 */

export const RESULTADOS_CONSULTA = ["respondida", "sin_respuesta", "fallback", "tope", "rechazada", "error"] as const;
export type ResultadoConsulta = (typeof RESULTADOS_CONSULTA)[number];

export type CanalMigue = "chat" | "informe";

export interface DatosConsulta {
  canal: CanalMigue;
  resultado: ResultadoConsulta;
  herramientas?: readonly string[];
  duracionMs: number;
  tokensEntrada?: number | null;
  tokensSalida?: number | null;
  modelo?: string | null;
  pantalla?: string | null;
  pregunta: string;
  respuesta: string;
  usuarioId: string;
}

/** Lo que va a la base, ya acotado. Pura. */
export function filaDeConsulta(d: DatosConsulta) {
  return {
    canal: d.canal,
    resultado: d.resultado,
    herramientas: [...(d.herramientas ?? [])].slice(0, 20),
    duracionMs: Math.max(0, Math.round(d.duracionMs)),
    tokensEntrada: d.tokensEntrada ?? null,
    tokensSalida: d.tokensSalida ?? null,
    modelo: d.modelo ? d.modelo.slice(0, 100) : null,
    pantalla: d.pantalla && /^[a-z][a-z0-9-]{0,39}$/.test(d.pantalla) ? d.pantalla : null,
    pregunta: d.resultado === "rechazada" ? "" : recortar(taparNombresPresentados(d.pregunta), LARGO_REGISTRO),
    respuesta: recortar(d.respuesta, LARGO_REGISTRO),
    usuarioId: d.usuarioId,
  };
}

export async function registrarConsulta(enTransaccion: <R>(fn: (q: Consulta) => Promise<R>) => Promise<R>, datos: DatosConsulta): Promise<void> {
  const f = filaDeConsulta(datos);
  try {
    await enTransaccion((q) =>
      q(
        `insert into consultas_migue (canal, resultado, herramientas, duracion_ms, tokens_entrada, tokens_salida, modelo, pantalla, pregunta, respuesta, usuario_id)
         values ($1, $2, $3::text[], $4, $5, $6, $7, $8, $9, $10, $11)`,
        [f.canal, f.resultado, f.herramientas, f.duracionMs, f.tokensEntrada, f.tokensSalida, f.modelo, f.pantalla, f.pregunta, f.respuesta, f.usuarioId],
      ),
    );
  } catch (error) {
    log("migue.registro_fallo", { canal: datos.canal, resultado: datos.resultado, error: resumenError(error) });
  }
}
