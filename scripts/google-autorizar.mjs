// Conecta la cuenta de Google de la DIA al tablero (D-009): la persona que tiene la cuenta
// autoriza una vez, en el navegador, que el tablero LEA planillas. El script guarda en .env.local
// el permiso que devuelve Google (refresh token) y el correo de la cuenta. Nunca ve la contraseña.
//
//   npm run google:autorizar -- --cuenta <correo de la DIA> [--probar <link de una planilla>]
//
// Antes: GOOGLE_OAUTH_CLIENTE_ID y GOOGLE_OAUTH_CLIENTE_SECRETO en .env.local (cliente OAuth de
// tipo «App de escritorio», docs/fuentes.md). Para el servidor, se copian después las variables
// GOOGLE_OAUTH_TOKEN y GOOGLE_OAUTH_CUENTA de .env.local a su configuración.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { correoDeIdToken, credencialGoogle, leerPlanillaGoogle, parPkce, URL_TOKEN, urlDeAutorizacion } from "../src/features/sincronizacion/google.ts";
import { idDePlanilla } from "../src/domain/fuentes.ts";
import { RAIZ } from "./lib.mjs";

const arg = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const cuentaEsperada = arg("--cuenta")?.trim().toLowerCase();
const planillaDePrueba = arg("--probar");
const clienteId = process.env.GOOGLE_OAUTH_CLIENTE_ID?.trim();
const clienteSecreto = process.env.GOOGLE_OAUTH_CLIENTE_SECRETO?.trim();

if (!clienteId || !clienteSecreto) {
  console.error("Faltan GOOGLE_OAUTH_CLIENTE_ID y GOOGLE_OAUTH_CLIENTE_SECRETO en .env.local. Cómo crearlos: docs/fuentes.md, «Puesta en marcha».");
  process.exit(1);
}

/** Escribe o reemplaza variables en .env.local, sin tocar las demás. */
function guardarEnEnvLocal(valores) {
  const archivo = path.join(RAIZ, ".env.local");
  let lineas = fs.existsSync(archivo) ? fs.readFileSync(archivo, "utf8").split(/\r?\n/) : [];
  for (const [clave, valor] of Object.entries(valores)) {
    const nueva = `${clave}=${valor}`;
    const i = lineas.findIndex((l) => l.startsWith(`${clave}=`));
    if (i >= 0) lineas[i] = nueva;
    else lineas.push(nueva);
  }
  lineas = lineas.filter((l, i) => l !== "" || i < lineas.length - 1);
  fs.writeFileSync(archivo, `${lineas.join("\n")}\n`, { mode: 0o600 });
}

const { verificador, desafio } = parPkce();
const estado = randomBytes(16).toString("hex");

// Google devuelve el código a esta misma computadora (127.0.0.1), a un puerto libre.
let redireccion = "";
const codigo = await new Promise((resolver, rechazar) => {
  const servidor = http.createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1");
    if (u.pathname !== "/") {
      res.writeHead(404).end();
      return;
    }
    const error = u.searchParams.get("error");
    const ok = !error && u.searchParams.get("state") === estado && u.searchParams.get("code");
    res.writeHead(ok ? 200 : 400, { "content-type": "text/html; charset=utf-8" });
    res.end(
      `<!doctype html><meta charset="utf-8"><title>Tablero de Capital Humano</title><body style="font-family:system-ui;padding:2rem">` +
        (ok ? "<h1>Listo</h1><p>Ya podés cerrar esta pestaña y volver a la terminal.</p>" : "<h1>No se pudo autorizar</h1><p>Volvé a la terminal para ver el motivo.</p>") +
        "</body>",
    );
    servidor.close();
    clearTimeout(limite);
    if (error) rechazar(new Error(error === "access_denied" ? "Se canceló la autorización en Google." : `Google respondió: ${error}.`));
    else if (!ok) rechazar(new Error("La respuesta de Google no corresponde a este pedido. Volvé a correr el script."));
    else resolver(u.searchParams.get("code"));
  });
  const limite = setTimeout(() => {
    servidor.close();
    rechazar(new Error("Pasaron 5 minutos sin respuesta. Volvé a correr el script."));
  }, 5 * 60_000);
  servidor.listen(0, "127.0.0.1", () => {
    redireccion = `http://127.0.0.1:${servidor.address().port}/`;
    console.log("\n1. Abrí este link en el navegador e ingresá con la cuenta de Google de la DIA:\n");
    console.log(urlDeAutorizacion({ clienteId, redireccion, desafio, estado, cuenta: cuentaEsperada }));
    console.log("\n2. Aceptá el permiso «Ver tus hojas de cálculo de Google». El tablero solo lee: no puede editar ni borrar.");
    console.log("\nEsperando la respuesta de Google…");
  });
}).catch((e) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});

const r = await fetch(URL_TOKEN, {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    code: codigo,
    redirect_uri: redireccion,
    client_id: clienteId,
    client_secret: clienteSecreto,
    code_verifier: verificador,
  }),
});
const tokens = await r.json().catch(() => ({}));
if (!r.ok || !tokens.refresh_token) {
  console.error(`\n✗ Google no entregó el permiso permanente${tokens.error ? ` (${tokens.error})` : ""}. Revisá que el cliente OAuth sea de tipo «App de escritorio» y volvé a intentar.`);
  process.exit(1);
}
const correo = correoDeIdToken(tokens.id_token)?.toLowerCase();
if (!correo) {
  console.error("\n✗ No se pudo confirmar con qué cuenta se autorizó. Volvé a intentar.");
  process.exit(1);
}
if (cuentaEsperada && correo !== cuentaEsperada) {
  console.error(`\n✗ Se autorizó con ${correo}, no con ${cuentaEsperada}. No se guardó nada: volvé a correr el script e ingresá con la cuenta correcta.`);
  process.exit(1);
}
if (!String(tokens.scope ?? "").includes("spreadsheets.readonly")) {
  console.error("\n✗ No se aceptó el permiso para leer planillas. Volvé a correr el script y tildalo.");
  process.exit(1);
}

guardarEnEnvLocal({ GOOGLE_OAUTH_TOKEN: tokens.refresh_token, GOOGLE_OAUTH_CUENTA: correo });
console.log(`\n✓ Cuenta conectada: ${correo}. Se guardó en .env.local (GOOGLE_OAUTH_TOKEN y GOOGLE_OAUTH_CUENTA).`);
console.log("  Para el servidor, copiá esas dos variables a su configuración. Reiniciá `npm run dev` para que las tome.");

if (planillaDePrueba) {
  const id = idDePlanilla(planillaDePrueba);
  if (!id) {
    console.error("✗ El link de --probar no es de una planilla de Google Sheets.");
    process.exit(1);
  }
  try {
    const credencial = credencialGoogle({ ...process.env, GOOGLE_OAUTH_TOKEN: tokens.refresh_token, GOOGLE_OAUTH_CUENTA: correo });
    const libro = await leerPlanillaGoogle(id, credencial);
    console.log(`✓ Se pudo leer «${libro.titulo}» (${libro.hojas.length} hojas).`);
  } catch (e) {
    console.error(`✗ La cuenta quedó conectada, pero no se pudo leer la planilla de prueba: ${e.message}`);
    process.exit(1);
  }
}
