"use server";

import { revalidatePath } from "next/cache";
import type { Aviso } from "@/domain/corte";
import { esFuenteEnUso, FUENTES, idDePlanilla } from "@/domain/fuentes";
import { baseDirecta } from "@/lib/db";
import { entorno } from "@/lib/entorno";
import { log, resumenError } from "@/lib/log";
import { crearLector, esReferenciaDesarrollo, REFERENCIA_CIVITAS } from "./lectores";
import { sincronizarFuente, sincronizarTodas, type ResultadoSincronizacion } from "./motor";
import { exigirUsuario } from "@/lib/auth/sesion";

export interface EstadoSincronizacion {
  ok: boolean;
  mensaje: string;
  avisos?: Aviso[];
  detalle?: string[];
}

const MAX_PLANILLAS = 12;
const desarrollo = () => entorno.modoLocal && !entorno.produccion;
const lector = () => crearLector({ desarrollo: desarrollo() });
const nombreDe = (id: string) => FUENTES.find((f) => f.id === id)?.nombre ?? id;

function comoEstado(r: ResultadoSincronizacion): EstadoSincronizacion {
  return { ok: r.estado !== "error", mensaje: `${nombreDe(r.fuente)}: ${r.mensaje}`, avisos: r.avisos };
}

/** Guarda los links de las planillas de una fuente y, si quedó activa, la sincroniza enseguida. */
export async function guardarFuenteAccion(_: EstadoSincronizacion | null, form: FormData): Promise<EstadoSincronizacion> {
  await exigirUsuario();
  const fuente = String(form.get("fuente") ?? "");
  if (!esFuenteEnUso(fuente)) return { ok: false, mensaje: "Esa fuente no existe." };
  // Civitas no tiene links: se usa o no, y la conexión está en el entorno (D-010).
  const escritas = (fuente === "civitas" ? (form.get("usar") === "on" ? REFERENCIA_CIVITAS : "") : String(form.get("planillas") ?? ""))
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (escritas.length > MAX_PLANILLAS) return { ok: false, mensaje: `Se pueden cargar hasta ${MAX_PLANILLAS} planillas por fuente.` };
  const planillas: string[] = [];
  for (const p of escritas) {
    const ref = fuente === "civitas" ? p : (idDePlanilla(p) ?? (desarrollo() && esReferenciaDesarrollo(p) ? p : null));
    if (!ref) {
      return { ok: false, mensaje: `No reconocemos «${p.length > 60 ? `${p.slice(0, 60)}…` : p}» como link de Google Sheets. Copiá el link completo de la planilla.` };
    }
    if (!planillas.includes(ref)) planillas.push(ref);
  }
  const activa = form.get("activa") === "on";

  try {
    const db = await baseDirecta();
    // Sin huella: la próxima lectura escribe los datos aunque las planillas sean las mismas.
    await db.query("update fuentes set planillas = $2, activa = $3, huella = null where id = $1", [fuente, planillas, activa]);
    log("fuente.configurada", { fuente, planillas: planillas.length, activa });
    if (!planillas.length || !activa) {
      revalidatePath("/", "layout");
      return { ok: true, mensaje: `${nombreDe(fuente)}: ${planillas.length ? "guardada y pausada." : fuente === "civitas" ? "ya no se usa." : "quedó sin planillas."}` };
    }
    const r = await sincronizarFuente(db, fuente, lector(), { origen: "manual" });
    revalidatePath("/", "layout");
    return comoEstado(r);
  } catch (error) {
    log("fuente.error", { fuente, error: resumenError(error) });
    return { ok: false, mensaje: "No pudimos guardar la fuente. Probá de nuevo." };
  }
}

/** «Sincronizar ahora»: una fuente o todas las configuradas. */
export async function sincronizarAccion(_: EstadoSincronizacion | null, form: FormData): Promise<EstadoSincronizacion> {
  await exigirUsuario();
  const cual = String(form.get("fuente") ?? "todas");
  if (cual !== "todas" && !esFuenteEnUso(cual)) return { ok: false, mensaje: "Esa fuente no existe." };
  try {
    const db = await baseDirecta();
    if (cual !== "todas") {
      const r = await sincronizarFuente(db, cual, lector(), { origen: "manual" });
      revalidatePath("/", "layout");
      return comoEstado(r);
    }
    const rs = await sincronizarTodas(db, lector(), { origen: "manual" });
    revalidatePath("/", "layout");
    if (!rs.length) return { ok: false, mensaje: "Todavía no hay fuentes con planillas configuradas." };
    const errores = rs.filter((r) => r.estado === "error");
    return {
      ok: errores.length === 0,
      mensaje: errores.length
        ? `${errores.length} de ${rs.length} fuentes no se pudieron sincronizar.`
        : `Listo: ${rs.filter((r) => r.estado === "ok").length} fuentes actualizadas y ${rs.filter((r) => r.estado === "sin-cambios").length} sin cambios.`,
      detalle: rs.map((r) => `${nombreDe(r.fuente)}: ${r.mensaje}`),
    };
  } catch (error) {
    log("sincronizacion.error", { fuente: cual, error: resumenError(error) });
    return { ok: false, mensaje: "Falló la sincronización. Probá de nuevo en un rato." };
  }
}
