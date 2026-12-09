"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cambiarCuenta, crearCuenta, restablecerCuenta } from "@/features/acceso/cuentas";
import { exigirAdministrador } from "@/lib/auth/sesion";
import { baseDirecta } from "@/lib/db";
import { log } from "@/lib/log";

/**
 * Acciones de la sección Usuarios (D-014). Cada una vuelve a pedir que quien la llama administre.
 * La contraseña temporal vuelve una sola vez en la respuesta y no se guarda ni se loguea.
 */
export interface EstadoCuenta {
  ok: boolean;
  mensaje: string;
  temporal?: string;
  usuario?: string;
}

const id = z.string().uuid();

export async function crearCuentaAccion(_: EstadoCuenta | null, form: FormData): Promise<EstadoCuenta> {
  await exigirAdministrador();
  const r = await crearCuenta(await baseDirecta(), {
    usuario: String(form.get("usuario") ?? ""),
    nombre: String(form.get("nombre") ?? ""),
    administra: form.get("administra") === "si",
  });
  if (!r.ok) return { ok: false, mensaje: r.error };
  log("usuarios.creada", {});
  revalidatePath("/usuarios");
  return { ok: true, mensaje: "Cuenta creada.", temporal: r.temporal, usuario: r.usuario };
}

export async function restablecerCuentaAccion(_: EstadoCuenta | null, form: FormData): Promise<EstadoCuenta> {
  await exigirAdministrador();
  const cuenta = id.safeParse(form.get("id"));
  if (!cuenta.success) return { ok: false, mensaje: "Esa cuenta no existe." };
  const r = await restablecerCuenta(await baseDirecta(), cuenta.data);
  if (!r.ok) return { ok: false, mensaje: r.error };
  log("usuarios.restablecida", {});
  revalidatePath("/usuarios");
  return { ok: true, mensaje: "Contraseña restablecida.", temporal: r.temporal, usuario: r.usuario };
}

const esquemaCambio = z.object({ id, campo: z.enum(["activo", "administra"]), valor: z.enum(["si", "no"]) });

export async function cambiarCuentaAccion(_: EstadoCuenta | null, form: FormData): Promise<EstadoCuenta> {
  const yo = await exigirAdministrador();
  const d = esquemaCambio.safeParse(Object.fromEntries(form));
  if (!d.success) return { ok: false, mensaje: "No se pudo hacer el cambio." };
  const valor = d.data.valor === "si";
  const cambio = d.data.campo === "activo" ? { activo: valor } : { administra: valor };
  const r = await cambiarCuenta(await baseDirecta(), d.data.id, cambio, yo.id);
  if (!r.ok) return { ok: false, mensaje: r.error };
  log("usuarios.cambiada", { campo: d.data.campo, valor });
  revalidatePath("/usuarios");
  return { ok: true, mensaje: "Listo." };
}
