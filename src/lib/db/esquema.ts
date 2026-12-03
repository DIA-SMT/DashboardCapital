// Migraciones. Sin `server-only` y sin imports relativos a propósito: lo usan la app
// (modo local), los tests de integración y `npm run db:migrar`, que lo importa con el
// soporte nativo de TypeScript de Node.
import fs from "node:fs";
import path from "node:path";

/** Lo mínimo que hace falta de un cliente Postgres (PGlite o postgres.js). */
export interface Ejecutor {
  /** Varias sentencias, sin parámetros. */
  exec(sql: string): Promise<unknown>;
  /** Una sentencia con parámetros posicionales ($1, $2…). */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Corre `fn` en una transacción (con su propio ejecutor). */
  transaccion<R>(fn: (tx: Ejecutor) => Promise<R>): Promise<R>;
}

export function carpetaMigraciones(raiz = process.cwd()) {
  return path.join(raiz, "supabase", "migrations");
}

export function listarMigraciones(carpeta = carpetaMigraciones()) {
  return fs
    .readdirSync(/*turbopackIgnore: true*/ carpeta)
    .filter((f) => /^\d{14}_[a-z0-9_]+\.sql$/.test(f))
    .sort();
}

/** Aplica, en orden y cada una en su transacción, las migraciones que falten. Devuelve las aplicadas. */
export async function aplicarMigraciones(db: Ejecutor, carpeta = carpetaMigraciones()): Promise<string[]> {
  await db.exec(
    "create table if not exists migraciones_aplicadas (nombre text primary key, aplicada_at timestamptz not null default now());" +
      "alter table migraciones_aplicadas enable row level security;",
  );
  const hechas = new Set((await db.query<{ nombre: string }>("select nombre from migraciones_aplicadas")).map((r) => r.nombre));
  const aplicadas: string[] = [];
  for (const archivo of listarMigraciones(carpeta)) {
    if (hechas.has(archivo)) continue;
    const sql = fs.readFileSync(/*turbopackIgnore: true*/ path.join(carpeta, archivo), "utf8");
    await db.transaccion(async (tx) => {
      await tx.exec(sql);
      await tx.query("insert into migraciones_aplicadas (nombre) values ($1)", [archivo]);
    });
    aplicadas.push(archivo);
  }
  return aplicadas;
}
