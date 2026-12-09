// Alta y cambios de cuentas del tablero (D-012, D-014), sin Next: los usan la sección Usuarios,
// `npm run usuarios` y los tests de integración.
import type { Ejecutor } from "../../lib/db/esquema.ts";
import { generarClaveTemporal, hashearClave } from "../../lib/auth/clave.ts";
import { LARGO_MAXIMO_USUARIO, normalizarUsuario } from "./ingreso.ts";

export const LARGO_MAXIMO_NOMBRE = 120;

export interface Cuenta {
  id: string;
  usuario: string;
  nombre: string;
  activo: boolean;
  administra: boolean;
  debe_cambiar_clave: boolean;
  ultimo_ingreso_at: string | null;
}

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const esCorreo = (v: string) => v.length <= LARGO_MAXIMO_USUARIO && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export async function listarCuentas(db: Ejecutor): Promise<Cuenta[]> {
  return db.query<Cuenta>(
    `select id, usuario, nombre, activo, administra, debe_cambiar_clave, ultimo_ingreso_at::text
       from usuarios order by activo desc, nombre`,
  );
}

/** Crea la cuenta con una contraseña temporal, que se devuelve para mostrarla una sola vez. */
export async function crearCuenta(
  db: Ejecutor,
  datos: { usuario: string; nombre: string; administra?: boolean },
): Promise<Resultado<{ id: string; usuario: string; temporal: string }>> {
  const usuario = normalizarUsuario(datos.usuario);
  const nombre = datos.nombre.trim().replace(/\s+/g, " ");
  if (!esCorreo(usuario)) return { ok: false, error: "Escribí un correo válido." };
  if (!nombre || nombre.length > LARGO_MAXIMO_NOMBRE) return { ok: false, error: `Escribí el nombre (hasta ${LARGO_MAXIMO_NOMBRE} caracteres).` };
  const [ya] = await db.query("select 1 from usuarios where usuario = $1", [usuario]);
  if (ya) return { ok: false, error: "Ya hay una cuenta con ese correo. Si se olvidó la contraseña, restablecela." };
  const temporal = generarClaveTemporal();
  const [{ id }] = await db.query<{ id: string }>(
    "insert into usuarios (usuario, nombre, clave_hash, administra) values ($1, $2, $3, $4) returning id",
    [usuario, nombre, await hashearClave(temporal), datos.administra === true],
  );
  return { ok: true, id, usuario, temporal };
}

/** Contraseña temporal nueva: cierra las sesiones abiertas y pide elegir una propia al ingresar. */
export async function restablecerCuenta(db: Ejecutor, id: string): Promise<Resultado<{ usuario: string; temporal: string }>> {
  const temporal = generarClaveTemporal();
  const [c] = await db.query<{ usuario: string }>(
    "update usuarios set clave_hash = $2, debe_cambiar_clave = true, sesion_version = sesion_version + 1 where id = $1 returning usuario",
    [id, await hashearClave(temporal)],
  );
  return c ? { ok: true, usuario: c.usuario, temporal } : { ok: false, error: "Esa cuenta no existe." };
}

/**
 * Activa, desactiva o cambia si administra. Nunca deja el tablero sin una cuenta activa que
 * administre, y `quien` (la cuenta que hace el cambio) no puede quitarse ni desactivarse a sí misma.
 */
export async function cambiarCuenta(
  db: Ejecutor,
  id: string,
  cambio: { activo: boolean } | { administra: boolean },
  quien?: string,
): Promise<Resultado> {
  const quita = ("activo" in cambio && !cambio.activo) || ("administra" in cambio && !cambio.administra);
  if (quita && quien === id) return { ok: false, error: "No podés desactivar tu propia cuenta ni quitarle la administración: pedíselo a otra persona que administre." };
  const [c] = await db.query<{ activo: boolean; administra: boolean }>("select activo, administra from usuarios where id = $1", [id]);
  if (!c) return { ok: false, error: "Esa cuenta no existe." };
  if (quita && c.activo && c.administra) {
    const [{ otras }] = await db.query<{ otras: number }>("select count(*)::int as otras from usuarios where activo and administra and id <> $1", [id]);
    if (!otras) return { ok: false, error: "Es la única cuenta que administra: primero dale la administración a otra." };
  }
  if ("activo" in cambio) {
    // Desactivar cierra sus sesiones al instante.
    await db.query("update usuarios set activo = $2, sesion_version = sesion_version + case when $2 then 0 else 1 end where id = $1", [id, cambio.activo]);
  } else {
    await db.query("update usuarios set administra = $2 where id = $1", [id, cambio.administra]);
  }
  return { ok: true };
}

/** Para `npm run usuarios`: la cuenta por su correo. */
export async function idDeCuenta(db: Ejecutor, usuario: string): Promise<string | null> {
  const [c] = await db.query<{ id: string }>("select id from usuarios where usuario = $1", [normalizarUsuario(usuario)]);
  return c?.id ?? null;
}
