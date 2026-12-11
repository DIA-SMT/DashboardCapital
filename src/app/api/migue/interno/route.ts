import { NextResponse, type NextRequest } from "next/server";
import { esPantalla } from "@/features/migue/ayuda";
import { responderChat } from "@/features/migue/chat";
import { historialValido, LARGO_MAXIMO_PREGUNTA } from "@/features/migue/limites";
import { dependenciasChat, registrar, reportarAlTablero } from "@/features/migue/servidor";
import { envioDelMismoSitio } from "@/lib/auth/red";
import { usuarioDeAccion } from "@/lib/auth/sesion";
import { log, resumenError } from "@/lib/log";

/**
 * POST /api/migue/interno: el chat de Migue (D-017, estándar DIA 05 §2).
 * `{ pregunta, pantalla?, historial? }` → `{ respuesta, enlaces }`.
 *
 * Con sesión: el proxy contesta 401 sin ella, y acá se vuelve a pedir el usuario, que es la
 * barrera de verdad. Solo llegan las preguntas libres: las de cada pantalla se contestan en el
 * navegador.
 */

// Hasta 4 vueltas con el modelo (12 s cada una como mucho) dentro de un plazo de 40 s.
export const maxDuration = 60;

const CABECERAS = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest): Promise<NextResponse> {
  const usuario = await usuarioDeAccion();
  if (!usuario) return NextResponse.json({ error: "Sin sesión" }, { status: 401, headers: CABECERAS });
  if (!envioDelMismoSitio(request.headers)) return NextResponse.json({ error: "Origen no permitido" }, { status: 403, headers: CABECERAS });
  let cuerpo: { pregunta?: unknown; pantalla?: unknown; historial?: unknown };
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400, headers: CABECERAS });
  }
  const pregunta = typeof cuerpo.pregunta === "string" ? cuerpo.pregunta.replace(/\s+/g, " ").trim() : "";
  if (!pregunta) return NextResponse.json({ error: "Falta la pregunta" }, { status: 400, headers: CABECERAS });
  if (pregunta.length > LARGO_MAXIMO_PREGUNTA) {
    return NextResponse.json({ error: `La pregunta es muy larga: hasta ${LARGO_MAXIMO_PREGUNTA} caracteres.` }, { status: 400, headers: CABECERAS });
  }
  // Una pantalla que no se conoce no es un error: el chat pudo quedar viejo después de un despliegue.
  const pantalla = esPantalla(cuerpo.pantalla) ? cuerpo.pantalla : null;

  const empezo = new Date();
  const registro = { canal: "chat" as const, usuarioId: usuario.id, pantalla, pregunta };
  try {
    const r = await responderChat(dependenciasChat(), usuario, { pregunta, historial: historialValido(cuerpo.historial), pantalla });
    await registrar({
      ...registro,
      resultado: r.resultado,
      herramientas: r.herramientas,
      duracionMs: Date.now() - empezo.getTime(),
      modelo: r.modelo,
      tokensEntrada: r.tokensEntrada,
      tokensSalida: r.tokensSalida,
      respuesta: r.respuesta,
    });
    reportarAlTablero(r.resuelta, empezo);
    log("migue.chat", { resultado: r.resultado, herramientas: r.herramientas.length, ms: Date.now() - empezo.getTime() });
    return NextResponse.json({ respuesta: r.respuesta, enlaces: r.enlaces }, { headers: CABECERAS });
  } catch (error) {
    log("migue.chat_fallo", { error: resumenError(error) });
    await registrar({ ...registro, resultado: "error", duracionMs: Date.now() - empezo.getTime(), respuesta: "" });
    reportarAlTablero(false, empezo);
    return NextResponse.json({ error: "No pude responder ahora" }, { status: 500, headers: CABECERAS });
  }
}
