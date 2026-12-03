// Aplica las migraciones pendientes de supabase/migrations.
//   npm run db:migrar
// Va ANTES de cada deploy que traiga una migración nueva. Es idempotente.
import path from "node:path";
import { aplicarMigraciones } from "../src/lib/db/esquema.ts";
import { conectar, RAIZ } from "./lib.mjs";

const { db, cerrar } = await conectar();
try {
  const aplicadas = await aplicarMigraciones(db, path.join(RAIZ, "supabase", "migrations"));
  console.log(aplicadas.length ? `Migraciones aplicadas: ${aplicadas.join(", ")}` : "No había migraciones pendientes.");
} finally {
  await cerrar();
}
