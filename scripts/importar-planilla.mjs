// Importa la planilla vieja completa (descargada de Google Sheets como .xlsx): todas las hojas
// con fecha como cortes, más CANTIDAD AGENTES y POR SECRETARIA como históricos.
//   npm run importar:planilla -- ruta/al/archivo.xlsx [--reemplazar]
// Con DATABASE_URL va a esa base; sin ella, a la base local (con `npm run dev` apagado).
// Es para la migración inicial: la planilla completa es grande para subirla desde la app.
import fs from "node:fs";
import path from "node:path";
import { aplicarMigraciones } from "../src/lib/db/esquema.ts";
import { leerLibro } from "../src/features/carga/excel.ts";
import { importarPlanilla } from "../src/features/carga/importar.ts";
import { conectar, RAIZ } from "./lib.mjs";

const ruta = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!ruta || !fs.existsSync(ruta)) {
  console.error("Uso: npm run importar:planilla -- ruta/al/archivo.xlsx [--reemplazar]");
  process.exit(1);
}
const reemplazar = process.argv.includes("--reemplazar");

console.log(`Leyendo ${path.basename(ruta)}…`);
const hojas = await leerLibro(fs.readFileSync(ruta));
const { db, cerrar } = await conectar({ permitirLocal: true });
try {
  await aplicarMigraciones(db, path.join(RAIZ, "supabase", "migrations"));
  const r = await importarPlanilla(db, hojas, { archivo: path.basename(ruta), reemplazar });
  for (const c of r.cortes) {
    console.log(`  ${c.fecha}: ${c.agentes} agentes (${c.enDotacion} en dotación)${c.reemplazado ? " · reemplazado" : ""}`);
    for (const a of c.avisos) console.log(`      aviso: ${a.mensaje}`);
  }
  for (const o of r.omitidos) console.log(`  ${o.hoja}: no se importó (${o.motivo})`);
  console.log(`Cortes importados: ${r.cortes.length}. Puntos de las series históricas: ${r.puntosHistoricos}.`);
} finally {
  await cerrar();
}
