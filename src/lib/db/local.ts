import "server-only";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { log } from "@/lib/log";
import { ejecutorPglite } from "./adaptadores";
import { aplicarMigraciones, type Ejecutor } from "./esquema";

// Una sola instancia por proceso, también entre recargas del servidor de desarrollo.
const global = globalThis as typeof globalThis & { __capitalBaseLocal?: Promise<Ejecutor> };

export function baseLocal() {
  global.__capitalBaseLocal ??= crear().catch((error) => {
    global.__capitalBaseLocal = undefined;
    throw error;
  });
  return global.__capitalBaseLocal;
}

async function crear(): Promise<Ejecutor> {
  const carpeta = path.join(process.cwd(), ".local", "pgdata");
  fs.mkdirSync(carpeta, { recursive: true });
  const pg = await PGlite.create({ dataDir: carpeta });
  const db = ejecutorPglite(pg);
  const aplicadas = await aplicarMigraciones(db);
  log("base_local.lista", { migraciones: aplicadas.length });
  return db;
}
