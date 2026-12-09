// Cuentas del tablero (D-012, D-014). Lo normal es manejarlas desde la sección Usuarios del
// tablero; este script es para la primera cuenta y para cuando nadie que administre puede entrar.
//
//   npm run usuarios -- crear --usuario correo@smt.gob.ar --nombre "Nombre Apellido" [--administra]
//   npm run usuarios -- restablecer --usuario correo@smt.gob.ar   (contraseña temporal nueva)
//   npm run usuarios -- administra --usuario correo@smt.gob.ar    (puede usar la sección Usuarios)
//   npm run usuarios -- desactivar --usuario correo@smt.gob.ar    (o activar)
//   npm run usuarios -- listar
//
// La contraseña temporal se muestra una sola vez, a quien corre el script, y no se guarda en
// ningún lado: se la pasás a la persona por un canal privado. Al ingresar, el tablero le pide una
// propia. Restablecer o desactivar cierra las sesiones abiertas de esa cuenta.
//
// En la VPS: cd /srv/tablero-capital/actual && sudo -u tablerocapital -H npm run usuarios -- …
import { cambiarCuenta, crearCuenta, idDeCuenta, listarCuentas, restablecerCuenta } from "../src/features/acceso/cuentas.ts";
import { conectar } from "./lib.mjs";

const [operacion, ...resto] = process.argv.slice(2);
const opcion = (nombre) => {
  const i = resto.indexOf(`--${nombre}`);
  return i >= 0 ? resto[i + 1]?.trim() : undefined;
};
const usuario = opcion("usuario");
const nombre = opcion("nombre");

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

const OPERACIONES = ["crear", "restablecer", "administra", "desactivar", "activar", "listar"];
if (!OPERACIONES.includes(operacion)) salir(`Uso: npm run usuarios -- <${OPERACIONES.join("|")}> [--usuario correo] [--nombre "Nombre"] [--administra]`);
if (operacion !== "listar" && !usuario) salir("Falta --usuario (el correo).");
if (operacion === "crear" && !nombre) salir('Falta --nombre "Nombre Apellido".');

const mostrarTemporal = (titulo, r) => {
  console.log(`\n${titulo}: ${r.usuario}`);
  console.log(`Contraseña temporal: ${r.temporal}`);
  console.log("Se muestra solo esta vez. Al ingresar, el tablero le pide que elija una propia.\n");
};

const { db, cerrar } = await conectar({ permitirLocal: true });
try {
  if (operacion === "listar") {
    const cuentas = await listarCuentas(db);
    if (!cuentas.length) console.log('No hay cuentas. Creá una con: npm run usuarios -- crear --usuario correo --nombre "Nombre" --administra');
    for (const c of cuentas) {
      const estado = !c.activo ? "desactivada" : c.debe_cambiar_clave ? "sin contraseña propia" : "activa";
      const ultimo = c.ultimo_ingreso_at ? new Date(c.ultimo_ingreso_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Tucuman" }) : "nunca";
      console.log(`${c.usuario} · ${c.nombre} · ${estado}${c.administra ? " · administra" : ""} · último ingreso: ${ultimo}`);
    }
  } else if (operacion === "crear") {
    const r = await crearCuenta(db, { usuario, nombre, administra: resto.includes("--administra") });
    if (!r.ok) salir(r.error);
    mostrarTemporal("Cuenta creada", r);
  } else {
    const id = await idDeCuenta(db, usuario);
    if (!id) salir(`No existe ${usuario}.`);
    if (operacion === "restablecer") {
      const r = await restablecerCuenta(db, id);
      if (!r.ok) salir(r.error);
      mostrarTemporal("Contraseña restablecida", r);
    } else {
      const cambio = operacion === "administra" ? { administra: true } : { activo: operacion === "activar" };
      const r = await cambiarCuenta(db, id, cambio);
      if (!r.ok) salir(r.error);
      console.log(`${usuario}: ${operacion === "administra" ? "ahora administra" : operacion === "activar" ? "activada" : "desactivada (se cerraron sus sesiones)"}.`);
    }
  }
} finally {
  await cerrar();
}
