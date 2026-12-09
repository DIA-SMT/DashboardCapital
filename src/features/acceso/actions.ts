"use server";

import { redirect } from "next/navigation";
import { destinoSeguro } from "@/domain/destino";
import { LARGO_MAXIMO_CLAVE, problemasDeClave } from "@/lib/auth/clave";
import { borrarSesion, emitirSesion, ipDelPedido, leerUsuario } from "@/lib/auth/sesion";
import { baseDirecta } from "@/lib/db";
import { log } from "@/lib/log";
import { cambiarClave, comprobarIngreso, normalizarUsuario } from "./ingreso";

export interface EstadoAcceso {
  error?: string;
  errores?: Partial<Record<"usuario" | "clave" | "nueva" | "repetida", string>>;
  usuario?: string;
}

const MENSAJES = {
  credenciales: "El correo o la contraseña no son correctos.",
  limite: "Hubo demasiados intentos. Esperá 15 minutos y probá de nuevo.",
  inactivo: "Tu cuenta está desactivada. Pedile a la DIA que la habilite.",
} as const;

export async function ingresarAccion(_: EstadoAcceso | null, form: FormData): Promise<EstadoAcceso> {
  const usuario = normalizarUsuario(String(form.get("usuario") ?? ""));
  const clave = String(form.get("clave") ?? "").slice(0, LARGO_MAXIMO_CLAVE + 1);
  if (!usuario || !clave) {
    return {
      error: "Completá los datos marcados.",
      errores: { ...(usuario ? {} : { usuario: "Escribí tu correo." }), ...(clave ? {} : { clave: "Escribí tu contraseña." }) },
      usuario,
    };
  }
  const r = await comprobarIngreso(await baseDirecta(), usuario, clave, await ipDelPedido());
  if (!r.ok) {
    // Sin el correo ni la IP: el registro no guarda datos de personas.
    log("acceso.rechazado", { motivo: r.motivo });
    return { error: MENSAJES[r.motivo], usuario };
  }
  await emitirSesion(r.id, r.sesionVersion);
  log("acceso.ingreso", {});
  redirect(r.debeCambiarClave ? "/cambiar-clave" : destinoSeguro(form.get("destino")));
}

export async function salirAccion() {
  await borrarSesion();
  redirect("/ingresar");
}

export async function cambiarClaveAccion(_: EstadoAcceso | null, form: FormData): Promise<EstadoAcceso> {
  const u = await leerUsuario();
  if (!u) redirect("/ingresar");
  const nueva = String(form.get("nueva") ?? "");
  const repetida = String(form.get("repetida") ?? "");
  const problemas = problemasDeClave(nueva);
  if (problemas.length) return { error: "Revisá la contraseña nueva.", errores: { nueva: problemas[0] } };
  if (nueva !== repetida) return { error: "Revisá la contraseña nueva.", errores: { repetida: "No coincide con la contraseña nueva." } };
  const version = await cambiarClave(await baseDirecta(), u.id, nueva);
  // Cambiar la contraseña cierra las otras sesiones; esta sigue con la versión nueva.
  await emitirSesion(u.id, version);
  redirect("/");
}
