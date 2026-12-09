// Cuentas del tablero (D-012). Las crea la DIA; cada persona elige su contraseña al primer ingreso.
//
//   npm run usuarios -- crear --usuario correo@smt.gob.ar --nombre "Nombre Apellido"
//   npm run usuarios -- restablecer --usuario correo@smt.gob.ar   (contraseña temporal nueva)
//   npm run usuarios -- desactivar --usuario correo@smt.gob.ar    (o activar)
//   npm run usuarios -- listar
//
// La contraseña temporal se muestra una sola vez, a quien corre el script, y no se guarda en
// ningún lado: se la pasás a la persona por un canal privado. Al ingresar, el tablero le pide una
// propia. Restablecer o desactivar cierra las sesiones abiertas de esa cuenta.
//
// En la VPS: sudo -u tablerocapital -H bash -c 'cd /srv/tablero-capital/actual && npm run usuarios -- …'
import { generarClaveTemporal, hashearClave } from "../src/lib/auth/clave.ts";
import { conectar } from "./lib.mjs";

const [operacion, ...resto] = process.argv.slice(2);
const opcion = (nombre) => {
  const i = resto.indexOf(`--${nombre}`);
  return i >= 0 ? resto[i + 1]?.trim() : undefined;
};
const usuario = opcion("usuario")?.toLowerCase();
const nombre = opcion("nombre");

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

const OPERACIONES = ["crear", "restablecer", "desactivar", "activar", "listar"];
if (!OPERACIONES.includes(operacion)) salir(`Uso: npm run usuarios -- <${OPERACIONES.join("|")}> [--usuario correo] [--nombre "Nombre"]`);
if (operacion !== "listar" && !usuario) salir("Falta --usuario (el correo).");
if (usuario && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuario)) salir("--usuario tiene que ser un correo.");
if (operacion === "crear" && !nombre) salir('Falta --nombre "Nombre Apellido".');

const { db, cerrar } = await conectar({ permitirLocal: true });
try {
  if (operacion === "listar") {
    const filas = await db.query(
      "select usuario, nombre, activo, debe_cambiar_clave, to_char(ultimo_ingreso_at at time zone 'America/Argentina/Tucuman', 'DD/MM/YYYY HH24:MI') as ultimo from usuarios order by usuario",
    );
    if (!filas.length) console.log("No hay cuentas. Creá una con: npm run usuarios -- crear --usuario correo --nombre \"Nombre\"");
    for (const f of filas) {
      const estado = !f.activo ? "desactivada" : f.debe_cambiar_clave ? "sin contraseña propia" : "activa";
      console.log(`${f.usuario} · ${f.nombre} · ${estado} · último ingreso: ${f.ultimo ?? "nunca"}`);
    }
  } else if (operacion === "crear" || operacion === "restablecer") {
    const temporal = generarClaveTemporal();
    const hash = await hashearClave(temporal);
    if (operacion === "crear") {
      const [ya] = await db.query("select 1 from usuarios where usuario = $1", [usuario]);
      if (ya) salir(`Ya existe ${usuario}. Para darle una contraseña nueva: npm run usuarios -- restablecer --usuario ${usuario}`);
      await db.query("insert into usuarios (usuario, nombre, clave_hash) values ($1, $2, $3)", [usuario, nombre.slice(0, 120), hash]);
    } else {
      const r = await db.query(
        "update usuarios set clave_hash = $2, debe_cambiar_clave = true, sesion_version = sesion_version + 1 where usuario = $1 returning 1",
        [usuario, hash],
      );
      if (!r.length) salir(`No existe ${usuario}.`);
    }
    console.log(`\n${operacion === "crear" ? "Cuenta creada" : "Contraseña restablecida"}: ${usuario}`);
    console.log(`Contraseña temporal: ${temporal}`);
    console.log("Se muestra solo esta vez. Al ingresar, el tablero le pide que elija una propia.\n");
  } else {
    const activo = operacion === "activar";
    const r = await db.query("update usuarios set activo = $2, sesion_version = sesion_version + 1 where usuario = $1 returning 1", [usuario, activo]);
    if (!r.length) salir(`No existe ${usuario}.`);
    console.log(`${usuario}: ${activo ? "activada" : "desactivada (se cerraron sus sesiones)"}.`);
  }
} finally {
  await cerrar();
}
