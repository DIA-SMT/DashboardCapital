// El ingreso con usuario y contraseña (D-012) sobre PGlite en memoria.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { cambiarClave, comprobarIngreso, LIMITE_INTENTOS } from "@/features/acceso/ingreso";
import { hashearClave } from "@/lib/auth/clave";
import { ejecutorPglite } from "@/lib/db/adaptadores";
import { aplicarMigraciones, type Ejecutor } from "@/lib/db/esquema";

let db: Ejecutor;

beforeAll(async () => {
  db = ejecutorPglite(await PGlite.create());
  await aplicarMigraciones(db);
  const hash = await hashearClave("temporal-1234", { N: 2 ** 10, r: 8, p: 1 });
  await db.query("insert into usuarios (usuario, nombre, clave_hash) values ('ana@smt.gob.ar', 'Ana', $1), ('beto@smt.gob.ar', 'Beto', $1)", [hash]);
  await db.query("update usuarios set activo = false where usuario = 'beto@smt.gob.ar'");
});

describe("ingreso", () => {
  it("con la contraseña temporal entra y tiene que cambiarla", async () => {
    const r = await comprobarIngreso(db, "ana@smt.gob.ar", "temporal-1234", "10.0.0.1");
    expect(r).toMatchObject({ ok: true, sesionVersion: 1, debeCambiarClave: true });
  });

  it("cambiar la contraseña sube la versión (cierra las otras sesiones) y la temporal deja de valer", async () => {
    const [{ id }] = await db.query<{ id: string }>("select id from usuarios where usuario = 'ana@smt.gob.ar'");
    expect(await cambiarClave(db, id, "mi clave nueva")).toBe(2);
    expect(await comprobarIngreso(db, "ana@smt.gob.ar", "temporal-1234", "10.0.0.1")).toEqual({ ok: false, motivo: "credenciales" });
    expect(await comprobarIngreso(db, "ana@smt.gob.ar", "mi clave nueva", "10.0.0.1")).toMatchObject({ ok: true, sesionVersion: 2, debeCambiarClave: false });
  });

  it("una cuenta desactivada no entra, y un usuario inexistente da el mismo error que una contraseña mala", async () => {
    expect(await comprobarIngreso(db, "beto@smt.gob.ar", "temporal-1234", "10.0.0.2")).toEqual({ ok: false, motivo: "inactivo" });
    expect(await comprobarIngreso(db, "nadie@smt.gob.ar", "lo-que-sea", "10.0.0.2")).toEqual({ ok: false, motivo: "credenciales" });
  });

  it("después de 5 intentos fallidos, la cuenta se bloquea 15 minutos aunque la contraseña sea correcta", async () => {
    for (let i = 0; i < LIMITE_INTENTOS.cuenta; i++) await comprobarIngreso(db, "ana@smt.gob.ar", `mala-${i}`, "10.0.0.3");
    expect(await comprobarIngreso(db, "ana@smt.gob.ar", "mi clave nueva", "10.0.0.4")).toEqual({ ok: false, motivo: "limite" });
    await db.query("update intentos_ingreso set creado_at = now() - interval '16 minutes'");
    expect(await comprobarIngreso(db, "ana@smt.gob.ar", "mi clave nueva", "10.0.0.4")).toMatchObject({ ok: true });
  });

  it("desde una IP, 20 fallidos bloquean cualquier cuenta", async () => {
    for (let i = 0; i < LIMITE_INTENTOS.ip; i++) await comprobarIngreso(db, `otro${i}@smt.gob.ar`, "mala", "10.0.0.9");
    expect(await comprobarIngreso(db, "ana@smt.gob.ar", "mi clave nueva", "10.0.0.9")).toEqual({ ok: false, motivo: "limite" });
  });
});

describe("cuentas (sección Usuarios, D-014)", () => {
  it("crea con contraseña temporal, no repite correo y restablece cerrando sesiones", async () => {
    const { crearCuenta, restablecerCuenta } = await import("@/features/acceso/cuentas");
    const r = await crearCuenta(db, { usuario: "  Caro@SMT.gob.ar ", nombre: "Caro  Díaz", administra: true });
    if (!r.ok) throw new Error(r.error);
    expect(r.usuario).toBe("caro@smt.gob.ar");
    expect(await comprobarIngreso(db, "caro@smt.gob.ar", r.temporal, "10.1.0.1")).toMatchObject({ ok: true, debeCambiarClave: true });
    expect(await crearCuenta(db, { usuario: "caro@smt.gob.ar", nombre: "Otra" })).toMatchObject({ ok: false });
    expect(await crearCuenta(db, { usuario: "no-es-correo", nombre: "X" })).toMatchObject({ ok: false });
    const otra = await restablecerCuenta(db, r.id);
    if (!otra.ok) throw new Error(otra.error);
    expect(await comprobarIngreso(db, "caro@smt.gob.ar", r.temporal, "10.1.0.1")).toEqual({ ok: false, motivo: "credenciales" });
    const [{ sesion_version }] = await db.query<{ sesion_version: number }>("select sesion_version from usuarios where id = $1", [r.id]);
    expect(sesion_version).toBe(2);
  });

  it("nunca deja el tablero sin quien administre, y nadie se desactiva a sí mismo", async () => {
    const { cambiarCuenta, idDeCuenta } = await import("@/features/acceso/cuentas");
    const caro = (await idDeCuenta(db, "caro@smt.gob.ar"))!;
    const ana = (await idDeCuenta(db, "ana@smt.gob.ar"))!;
    await db.query("update usuarios set administra = false where id <> $1", [caro]);
    expect(await cambiarCuenta(db, caro, { administra: false }, ana)).toMatchObject({ ok: false });
    expect(await cambiarCuenta(db, caro, { activo: false }, ana)).toMatchObject({ ok: false });
    expect(await cambiarCuenta(db, ana, { activo: false }, ana)).toMatchObject({ ok: false });
    expect(await cambiarCuenta(db, ana, { administra: true }, caro)).toEqual({ ok: true });
    expect(await cambiarCuenta(db, caro, { activo: false }, ana)).toEqual({ ok: true });
    const [c] = await db.query<{ activo: boolean; sesion_version: number }>("select activo, sesion_version from usuarios where id = $1", [caro]);
    expect(c).toEqual({ activo: false, sesion_version: 3 });
  });
});
