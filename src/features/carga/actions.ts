"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { generarPlanillaEjemplo } from "@/domain/datos-ejemplo";
import { ErrorImportacion, esHojaDeCorte, fechaDeNombreHoja, interpretarCorte, type Aviso } from "@/domain/corte";
import { cargarFuentesEjemplo } from "@/features/sincronizacion/lectores";
import { baseDirecta, conBase } from "@/lib/db";
import { entorno } from "@/lib/entorno";
import { log, resumenError } from "@/lib/log";
import { leerLibro } from "./excel";
import { guardarCorte, importarPlanilla } from "./importar";
import type { Ejecutor } from "@/lib/db/esquema";
import { exigirUsuario } from "@/lib/auth/sesion";

export interface EstadoCarga {
  ok: boolean;
  mensaje: string;
  avisos?: Aviso[];
  detalle?: string[];
}

const MAX_BYTES = 15 * 1024 * 1024;

const esquemaCarga = z.object({
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí la fecha del corte.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  reemplazar: z.literal("on").optional(),
});

/** `conBase` da una función de consulta; el importador necesita un Ejecutor con transacción. */
function comoEjecutor(q: <T>(t: string, p?: unknown[]) => Promise<T[]>): Ejecutor {
  const e: Ejecutor = {
    exec: (sql) => q(sql),
    query: q,
    // Ya estamos dentro de la transacción de conBase.
    transaccion: (fn) => fn(e),
  };
  return e;
}

/**
 * Sube un archivo .xlsx. Si es un export de un solo corte, se guarda con la fecha elegida (o la
 * del nombre de la hoja). Si es la planilla vieja completa, se importan todas sus hojas con fecha.
 */
export async function cargarArchivoAccion(_: EstadoCarga | null, form: FormData): Promise<EstadoCarga> {
  await exigirUsuario();
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: "Elegí un archivo .xlsx." };
  if (!/\.xlsx$/i.test(archivo.name)) return { ok: false, mensaje: "El archivo tiene que ser .xlsx (Excel). Si es de Google Sheets: Archivo → Descargar → Microsoft Excel." };
  if (archivo.size > MAX_BYTES) return { ok: false, mensaje: "El archivo pasa los 15 MB. Para la planilla completa usá el script de importación (README)." };
  const datos = esquemaCarga.safeParse({ fecha: form.get("fecha") ?? undefined, reemplazar: form.get("reemplazar") ?? undefined });
  if (!datos.success) return { ok: false, mensaje: datos.error.issues[0]?.message ?? "Revisá los datos del formulario." };
  const reemplazar = Boolean(datos.data.reemplazar);

  try {
    const hojas = await leerLibro(await archivo.arrayBuffer());
    const deCorte = hojas.filter((h) => esHojaDeCorte(h.filas));
    if (!deCorte.length) {
      return { ok: false, mensaje: "No encontramos una hoja con las columnas «Legajo» y «Conv». ¿Es el export de la nómina de Civitas?" };
    }

    // Planilla vieja: varias hojas con fecha en el nombre.
    const conFecha = deCorte.filter((h) => fechaDeNombreHoja(h.nombre));
    if (conFecha.length > 1) {
      const r = await conBase((q) => importarPlanilla(comoEjecutor(q), hojas, { archivo: archivo.name, reemplazar }));
      revalidatePath("/", "layout");
      log("carga.planilla", { cortes: r.cortes.length, omitidos: r.omitidos.length, historicos: r.puntosHistoricos });
      return {
        ok: r.cortes.length > 0 || r.puntosHistoricos > 0,
        mensaje: `Se importaron ${r.cortes.length} cortes y ${r.puntosHistoricos} valores de las series históricas.`,
        detalle: r.omitidos.map((o) => `${o.hoja}: ${o.motivo}`),
        avisos: r.cortes.flatMap((c) => c.avisos.map((a) => ({ ...a, mensaje: `${c.fecha.split("-").reverse().join("/")}: ${a.mensaje}` }))),
      };
    }

    const hoja = deCorte[0];
    const fecha = datos.data.fecha ?? fechaDeNombreHoja(hoja.nombre) ?? fechaDeNombreHoja(archivo.name.replace(/^.*?(\d{1,2}-\d{1,2}-\d{4}).*$/, "$1"));
    if (!fecha) return { ok: false, mensaje: "Elegí la fecha del corte: el archivo no la trae en el nombre." };
    const { agentes, avisos } = interpretarCorte(hoja.filas, fecha);
    const r = await conBase((q) => guardarCorte(comoEjecutor(q), { fecha, archivo: archivo.name, agentes, avisos, reemplazar }));
    revalidatePath("/", "layout");
    log("carga.corte", { agentes: r.agentes, dotacion: r.enDotacion, avisos: r.avisos.length, reemplazado: r.reemplazado });
    return {
      ok: true,
      mensaje: `Corte del ${fecha.split("-").reverse().join("/")} ${r.reemplazado ? "reemplazado" : "cargado"}: ${r.agentes} agentes, ${r.enDotacion} en la dotación.`,
      avisos: r.avisos,
    };
  } catch (error) {
    if (error instanceof ErrorImportacion) return { ok: false, mensaje: error.message };
    log("carga.error", { error: resumenError(error) });
    return { ok: false, mensaje: "No pudimos leer el archivo. Revisá que sea un .xlsx sin contraseña y volvé a intentar." };
  }
}

export async function borrarCorteAccion(form: FormData) {
  await exigirUsuario();
  const id = z.coerce.number().int().positive().safeParse(form.get("id"));
  if (!id.success) return;
  await conBase((q) => q("delete from cortes where id = $1", [id.data]));
  log("carga.corte_borrado", { id: id.data });
  revalidatePath("/", "layout");
}

const esquemaConvenio = z.object({
  codigo: z.coerce.number().int().min(0).max(9999),
  nombre: z.string().trim().min(2, "Escribí el nombre del convenio.").max(80),
  grupo: z.enum(["PLANTA PERMANENTE", "CONTRATADO", "DOCENTE", "FUNCIONARIO", "GABINETE", "TEMPORARIO", ""]),
});

export async function guardarConvenioAccion(_: EstadoCarga | null, form: FormData): Promise<EstadoCarga> {
  await exigirUsuario();
  const r = esquemaConvenio.safeParse(Object.fromEntries(form));
  if (!r.success) return { ok: false, mensaje: r.error.issues[0]?.message ?? "Revisá los datos." };
  const { codigo, nombre, grupo } = r.data;
  await conBase((q) =>
    q(
      `insert into convenios (codigo, nombre, grupo) values ($1, upper($2), nullif($3, ''))
       on conflict (codigo) do update set nombre = excluded.nombre, grupo = excluded.grupo`,
      [codigo, nombre, grupo],
    ),
  );
  log("convenio.guardado", { codigo, cuenta: Boolean(grupo) });
  revalidatePath("/", "layout");
  return { ok: true, mensaje: `Convenio ${codigo} guardado. Los indicadores ya lo cuentan ${grupo ? "en la dotación" : "fuera de la dotación"}.` };
}

/** Solo en modo local: carga la planilla de ejemplo (datos inventados) para ver el tablero. */
export async function cargarEjemploAccion(): Promise<EstadoCarga> {
  await exigirUsuario();
  if (!entorno.modoLocal || entorno.produccion) return { ok: false, mensaje: "Los datos de ejemplo solo se cargan en la base local." };
  const r = await conBase((q) => importarPlanilla(comoEjecutor(q), generarPlanillaEjemplo(), { archivo: "datos de ejemplo", reemplazar: true }));
  // Y las fuentes automáticas, apuntadas a sus planillas de ejemplo.
  const fuentes = await cargarFuentesEjemplo(await baseDirecta());
  revalidatePath("/", "layout");
  return {
    ok: true,
    mensaje: `Se cargaron ${r.cortes.length} cortes de ejemplo, sus series históricas y ${fuentes.filter((f) => f.estado === "ok").length} fuentes automáticas (datos inventados).`,
  };
}
