// Conexión a la base para los scripts. Importan los mismos módulos que la app gracias al
// soporte nativo de TypeScript de Node (22.18 o más nuevo).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Escribe o reemplaza variables en .env.local, sin tocar las demás. */
export function guardarEnEnvLocal(valores) {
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

/**
 * Con DIRECT_URL o DATABASE_URL: Postgres. Sin ninguna, la base local de PGlite (.local/pgdata),
 * que es la misma que usa `npm run dev`: hay que tener el servidor de desarrollo apagado.
 */
export async function conectar({ permitirLocal = false } = {}) {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) {
    if (!permitirLocal) {
      console.error("Falta DATABASE_URL (o DIRECT_URL). En modo local no hace falta: `npm run dev` crea la base y aplica las migraciones.");
      process.exit(1);
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const { ejecutorPglite } = await import("../src/lib/db/adaptadores.ts");
    const carpeta = path.join(RAIZ, ".local", "pgdata");
    fs.mkdirSync(carpeta, { recursive: true });
    const pg = await PGlite.create({ dataDir: carpeta });
    console.log("Base local (.local/pgdata). Si `npm run dev` está corriendo, apagalo antes.");
    return { db: ejecutorPglite(pg), cerrar: () => pg.close() };
  }
  const { default: postgres } = await import("postgres");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const ssl = process.env.DATABASE_SSL === "desactivado" || (local && process.env.DATABASE_SSL !== "requerido") ? false : "require";
  const sql = postgres(url, { max: 1, ssl, onnotice: () => {} });
  const { ejecutorPostgres } = await import("../src/lib/db/adaptadores.ts");
  return { db: ejecutorPostgres(sql), cerrar: () => sql.end({ timeout: 5 }) };
}
