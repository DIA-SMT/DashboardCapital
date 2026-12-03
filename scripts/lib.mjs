// Conexión a la base para los scripts. Importan los mismos módulos que la app gracias al
// soporte nativo de TypeScript de Node (22.18 o más nuevo).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
