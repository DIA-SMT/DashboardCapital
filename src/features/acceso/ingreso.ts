// Comprobación del ingreso, sin Next: la usan la acción de ingreso y los tests de integración.
import type { Ejecutor } from "../../lib/db/esquema.ts";
import { hashearClave, verificarClave } from "../../lib/auth/clave.ts";

export const LIMITE_INTENTOS = { cuenta: 5, ip: 20, minutos: 15 } as const;

export const LARGO_MAXIMO_USUARIO = 254;

/** El usuario es un correo, en minúsculas y sin espacios. */
export const normalizarUsuario = (valor: string) => valor.trim().toLowerCase().slice(0, LARGO_MAXIMO_USUARIO);

export type ResultadoIngreso =
  | { ok: true; id: string; sesionVersion: number; debeCambiarClave: boolean }
  | { ok: false; motivo: "credenciales" | "limite" | "inactivo" };

/**
 * Comprueba usuario y contraseña con límite de intentos (5 fallidos cada 15 minutos por cuenta y
 * 20 por IP). Anota cada intento. Con usuario inexistente tarda lo mismo (señuelo en clave.ts).
 */
export async function comprobarIngreso(db: Ejecutor, usuario: string, clave: string, ip: string): Promise<ResultadoIngreso> {
  const [{ cuenta, desde_ip }] = await db.query<{ cuenta: number; desde_ip: number }>(
    `select count(*) filter (where usuario = $1)::int as cuenta, count(*) filter (where ip = $2)::int as desde_ip
       from intentos_ingreso
      where not exitoso and creado_at > now() - make_interval(mins => $3)`,
    [usuario, ip, LIMITE_INTENTOS.minutos],
  );
  if (cuenta >= LIMITE_INTENTOS.cuenta || desde_ip >= LIMITE_INTENTOS.ip) return { ok: false, motivo: "limite" };

  const [u] = await db.query<{ id: string; clave_hash: string; activo: boolean; sesion_version: number; debe_cambiar_clave: boolean }>(
    "select id, clave_hash, activo, sesion_version, debe_cambiar_clave from usuarios where usuario = $1",
    [usuario],
  );
  const correcta = await verificarClave(clave, u?.clave_hash);
  await db.query("insert into intentos_ingreso (usuario, ip, exitoso) values ($1, $2, $3)", [usuario, ip, correcta && !!u?.activo]);
  // Se borran los intentos viejos de paso: la tabla queda chica.
  await db.query("delete from intentos_ingreso where creado_at < now() - interval '30 days'");
  if (!correcta || !u) return { ok: false, motivo: "credenciales" };
  if (!u.activo) return { ok: false, motivo: "inactivo" };
  await db.query("update usuarios set ultimo_ingreso_at = now() where id = $1", [u.id]);
  return { ok: true, id: u.id, sesionVersion: u.sesion_version, debeCambiarClave: u.debe_cambiar_clave };
}

/** Guarda una contraseña nueva elegida por la persona. Sube la versión: cierra las otras sesiones. */
export async function cambiarClave(db: Ejecutor, id: string, nueva: string): Promise<number> {
  const hash = await hashearClave(nueva);
  const [{ sesion_version }] = await db.query<{ sesion_version: number }>(
    "update usuarios set clave_hash = $2, debe_cambiar_clave = false, sesion_version = sesion_version + 1 where id = $1 returning sesion_version",
    [id, hash],
  );
  return sesion_version;
}
