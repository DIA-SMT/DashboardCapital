import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { conBase } from "@/lib/db";
import { COOKIE_SESION, firmarSesion, opcionesCookie, verificarSesion } from "./tokens";

/**
 * Sesión del tablero (D-012): usuario y contraseña propios, cookie firmada y la cuenta leída de la
 * base en cada pedido (así desactivar una cuenta o cambiar la contraseña la corta enseguida).
 */
export interface Usuario {
  id: string;
  usuario: string;
  nombre: string;
  debeCambiarClave: boolean;
  administra: boolean;
}

export const leerUsuario = cache(async (): Promise<Usuario | null> => {
  const datos = await verificarSesion((await cookies()).get(COOKIE_SESION)?.value);
  if (!datos) return null;
  const [u] = await conBase((q) =>
    q<{ id: string; usuario: string; nombre: string; debe_cambiar_clave: boolean; administra: boolean }>(
      "select id, usuario, nombre, debe_cambiar_clave, administra from usuarios where id = $1 and activo and sesion_version = $2",
      [datos.sub, datos.sv],
    ),
  );
  return u ? { id: u.id, usuario: u.usuario, nombre: u.nombre, debeCambiarClave: u.debe_cambiar_clave, administra: u.administra } : null;
});

/**
 * La barrera: cada página y cada acción la llama (el proxy solo redirige por comodidad). Sin sesión,
 * al ingreso; con la contraseña temporal, a elegir una propia.
 */
export async function exigirUsuario(): Promise<Usuario> {
  const u = await leerUsuario();
  if (!u) redirect("/ingresar");
  if (u.debeCambiarClave) redirect("/cambiar-clave");
  return u;
}

/** Para la sección Usuarios (D-014): a quien no administra le responde «no existe». */
export async function exigirAdministrador(): Promise<Usuario> {
  const u = await exigirUsuario();
  if (!u.administra) notFound();
  return u;
}

/** Para las acciones: el usuario o null, sin redirigir. */
export async function usuarioDeAccion(): Promise<Usuario | null> {
  const u = await leerUsuario();
  return u && !u.debeCambiarClave ? u : null;
}

export async function emitirSesion(id: string, sesionVersion: number, inicio = Math.floor(Date.now() / 1000)) {
  const token = await firmarSesion({ sub: id, sv: sesionVersion, inicio });
  (await cookies()).set(COOKIE_SESION, token, opcionesCookie());
}

export async function borrarSesion() {
  (await cookies()).delete(COOKIE_SESION);
}

/** IP del pedido, para el límite de intentos. nginx pisa X-Forwarded-For con la IP real. */
export async function ipDelPedido(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim().slice(0, 64);
}
