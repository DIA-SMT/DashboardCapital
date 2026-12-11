import { crearLector } from "@/features/sincronizacion/lectores";
import { sincronizarTodas } from "@/features/sincronizacion/motor";
import { cronAutorizado } from "@/lib/cron";
import { baseDirecta } from "@/lib/db";
import { entorno } from "@/lib/entorno";
import { log, resumenError } from "@/lib/log";

/**
 * Sincroniza todas las fuentes configuradas (D-007). La llama la tarea programada con
 * `Authorization: Bearer <CRON_SECRET>`; sin ese encabezado exacto responde 401 y no hace nada.
 * Es idempotente: si una planilla no cambió, no se vuelve a escribir.
 * GET porque es lo que manda Vercel Cron; también se acepta POST para un curl o un timer.
 */
async function sincronizar(request: Request) {
  const sinCache = { "Cache-Control": "no-store" };
  if (!cronAutorizado(request.headers.get("authorization"), entorno.CRON_SECRET)) {
    log("cron.no_autorizado", { tarea: "sincronizar", configurado: Boolean(entorno.CRON_SECRET) });
    return Response.json({ ok: false, error: "No autorizado" }, { status: 401, headers: sinCache });
  }
  try {
    const db = await baseDirecta();
    const resultados = await sincronizarTodas(db, crearLector({ desarrollo: entorno.modoLocal && !entorno.produccion }), { origen: "automatica" });
    const cuenta = (estado: string) => resultados.filter((r) => r.estado === estado).length;
    const datos = { fuentes: resultados.length, actualizadas: cuenta("ok"), sin_cambios: cuenta("sin-cambios"), errores: cuenta("error") };
    log("cron.sincronizar", datos);
    // De paso, la retención de Migue (D-017): consultas de más de 90 días y topes de más de un día.
    await db.query("select purgar_migue()").catch((error: unknown) => log("cron.purgar_migue_fallo", { error: resumenError(error) }));
    // Un error en alguna fuente responde 500 para que se vea en el panel de la tarea programada.
    return Response.json({ ok: datos.errores === 0, ...datos }, { status: datos.errores ? 500 : 200, headers: sinCache });
  } catch (error) {
    log("cron.sincronizar_fallo", { error: resumenError(error) });
    return Response.json({ ok: false, error: "La tarea falló: ver el log" }, { status: 500, headers: sinCache });
  }
}

export const GET = sincronizar;
export const POST = sincronizar;
