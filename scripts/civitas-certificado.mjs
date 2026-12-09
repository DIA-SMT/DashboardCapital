// Fija el certificado del SQL Server de Civitas (D-010). El servidor usa el certificado que SQL
// Server genera solo («SSL_Self_Signed_Fallback»), que no es de ninguna CA y cambia cada vez que
// se reinicia el servicio. Este script lo lee y lo guarda, así el tablero verifica que habla con
// ese servidor. Cuando la sincronización avise que no pudo comprobar el certificado, se vuelve a
// correr.
//
//   npm run civitas:certificado [-- --archivo .local/civitas.pem]
//
// Cómo lo lee: como `openssl s_client`, termina el saludo TLS, copia el certificado y corta la
// conexión antes del login. No manda el usuario ni la contraseña de .env.local: usa unos inventados.
//
// Ojo: así se confía en el certificado que responda la primera vez. Conviene correrlo desde la red
// municipal y, si se puede, comparar la huella SHA-256 que muestra con la que vea Sistemas.
import fs from "node:fs";
import path from "node:path";
import tls from "node:tls";
import { createRequire } from "node:module";
import { guardarEnEnvLocal, RAIZ } from "./lib.mjs";

const i = process.argv.indexOf("--archivo");
const relativo = (i > 0 ? process.argv[i + 1] : process.env.CIVITAS_CERTIFICADO?.trim()) || ".local/civitas.pem";
const archivo = path.resolve(RAIZ, relativo);
const servidor = process.env.CIVITAS_SERVIDOR?.trim();
const puerto = Number(process.env.CIVITAS_PUERTO?.trim() || 1433);
if (!servidor) {
  console.error("Falta CIVITAS_SERVIDOR en .env.local (y CIVITAS_PUERTO si no es 1433).");
  process.exit(1);
}

let certificado = null;
const conectar = tls.connect;
tls.connect = function (opciones, ...resto) {
  const socket = conectar.call(this, { ...opciones, rejectUnauthorized: false }, ...resto);
  socket.once("secureConnect", () => {
    const c = socket.getPeerCertificate(true);
    if (c?.raw) certificado = c;
    socket.destroy(new Error("certificado leído: se corta antes del login"));
  });
  return socket;
};
// El driver copia tls.connect al cargarse: se carga después de interceptarlo.
const mssql = createRequire(import.meta.url)("mssql");
const pool = new mssql.ConnectionPool({
  server: servidor,
  port: puerto,
  user: "captura_de_certificado",
  password: "no-es-una-contrasena",
  options: { encrypt: true },
  connectionTimeout: 15_000,
});
await pool.connect().catch(() => {});
await pool.close().catch(() => {});
tls.connect = conectar;

if (!certificado) {
  console.error(`No se pudo leer el certificado de ${servidor}:${puerto}. Revisá servidor y puerto, y que se llegue desde esta computadora.`);
  process.exit(1);
}
const pem = `-----BEGIN CERTIFICATE-----\n${certificado.raw.toString("base64").match(/.{1,64}/g).join("\n")}\n-----END CERTIFICATE-----\n`;
const anterior = fs.existsSync(archivo) ? fs.readFileSync(archivo, "utf8") : null;
const nombre = certificado.subject?.CN ?? "";

console.log(`Certificado de ${servidor}:${puerto}`);
console.log(`  A nombre de:   ${nombre || "(sin nombre)"}${certificado.subjectaltname ? ` · ${certificado.subjectaltname}` : ""}`);
console.log(`  Emitido por:   ${certificado.issuer?.CN ?? "(sin nombre)"}`);
console.log(`  Válido:        ${certificado.valid_from} → ${certificado.valid_to}`);
console.log(`  Huella SHA-256: ${certificado.fingerprint256}`);
if (anterior === pem) {
  console.log(`\n✓ Es el mismo que ya estaba en ${relativo}. No cambió nada.`);
  process.exit(0);
}
fs.mkdirSync(path.dirname(archivo), { recursive: true });
fs.writeFileSync(archivo, pem);
guardarEnEnvLocal({ CIVITAS_CERTIFICADO: relativo, ...(nombre ? { CIVITAS_NOMBRE_CERTIFICADO: nombre } : {}) });
console.log(`\n✓ ${anterior ? "Cambió el certificado (¿se reinició SQL Server?). Se reemplazó" : "Se guardó"} ${relativo} y se actualizó .env.local.`);
console.log("  En el servidor del tablero: copiar el archivo y las variables CIVITAS_CERTIFICADO y CIVITAS_NOMBRE_CERTIFICADO.");
