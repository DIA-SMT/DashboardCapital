// Sincroniza las fuentes configuradas (D-007) desde la línea de comandos: para un timer de
// systemd en el servidor municipal o para probar sin abrir la app. Hace lo mismo que
// /api/cron/sincronizar y que el botón «Sincronizar todo ahora» de Datos.
//   npm run sincronizar              (solo las planillas que cambiaron)
//   npm run sincronizar -- --forzar  (vuelve a escribir todo)
// En modo local (sin DATABASE_URL) usa .local/pgdata: apagá `npm run dev` antes.
import { crearLector } from "../src/features/sincronizacion/lectores.ts";
import { sincronizarTodas } from "../src/features/sincronizacion/motor.ts";
import { conectar, RAIZ } from "./lib.mjs";

const local = !(process.env.DIRECT_URL || process.env.DATABASE_URL);
const { db, cerrar } = await conectar({ permitirLocal: true });
try {
  const resultados = await sincronizarTodas(db, crearLector({ desarrollo: local, raiz: RAIZ }), {
    origen: "automatica",
    forzar: process.argv.includes("--forzar"),
  });
  if (!resultados.length) console.log("No hay fuentes con planillas configuradas. Se configuran en Datos → Fuentes automáticas.");
  for (const r of resultados) console.log(`${r.estado === "error" ? "✗" : "✓"} ${r.fuente}: ${r.mensaje}`);
  // De paso, la retención de Migue (D-017): consultas de más de 90 días y topes de más de un día.
  await db.query("select purgar_migue()").catch((error) => console.error(`No se pudo purgar el registro de Migue: ${String(error?.message ?? error).split("\n")[0]}`));
  process.exitCode = resultados.some((r) => r.estado === "error") ? 1 : 0;
} finally {
  await cerrar();
}
