// De qué lugar se lee cada planilla, según su referencia. Sin `server-only` ni alias: también lo
// usan el script `npm run sincronizar` y los tests.
//   * Un ID de Google Sheets: la planilla real, con la cuenta de Google configurada (D-007, D-009).
//   * «ejemplo:<fuente>:<n>»: planillas inventadas (src/domain/fuentes-ejemplo.ts). Solo en desarrollo.
//   * «civitas»: la base de Civitas (D-010), con la conexión del entorno.
//   * «local:<archivo>.xlsx»: un archivo de .local/fuentes/. Solo en desarrollo, para probar con
//     una planilla descargada sin pasar por Google.
import fs from "node:fs/promises";
import path from "node:path";
import type { Ejecutor } from "../../lib/db/esquema.ts";
import { esFuente, FUENTES_PLANILLA, FUENTES_RETIRADAS, type FuenteId, type Libro } from "../../domain/fuentes.ts";
import { librosEjemplo } from "../../domain/fuentes-ejemplo.ts";
import { hoyIso } from "../../lib/fechas.ts";
import { leerLibro } from "../carga/excel.ts";
import { leerCivitas } from "./civitas.ts";
import { leerPlanillaGoogle } from "./google.ts";
import { ErrorLectura, sincronizarTodas, type Lector } from "./motor.ts";

export const PREFIJO_EJEMPLO = "ejemplo:";
export const PREFIJO_LOCAL = "local:";
/** La única referencia de la fuente Civitas. */
export const REFERENCIA_CIVITAS = "civitas";

/** Las referencias de las planillas de ejemplo de una fuente (licencias y selección tienen dos). */
export const referenciasEjemplo = (fuente: FuenteId) => librosEjemplo(fuente).map((_, i) => `${PREFIJO_EJEMPLO}${fuente}:${i}`);

/** Si la referencia es de desarrollo (no se acepta en producción). */
export const esReferenciaDesarrollo = (ref: string) => ref.startsWith(PREFIJO_EJEMPLO) || ref.startsWith(PREFIJO_LOCAL);

async function leerEjemplo(ref: string): Promise<Libro> {
  const [fuente, n] = ref.slice(PREFIJO_EJEMPLO.length).split(":");
  const libro = esFuente(fuente) ? librosEjemplo(fuente)[Number(n)] : undefined;
  if (!libro) throw new ErrorLectura("ejemplo-inexistente", "No existe esa planilla de ejemplo.");
  return libro;
}

async function leerLocal(ref: string, raiz: string): Promise<Libro> {
  // Solo el nombre del archivo: nada de rutas que salgan de .local/fuentes.
  const nombre = path.basename(ref.slice(PREFIJO_LOCAL.length).trim());
  if (!/\.xlsx$/i.test(nombre)) throw new ErrorLectura("local-invalido", "El archivo local tiene que ser un .xlsx dentro de .local/fuentes.");
  try {
    const contenido = await fs.readFile(path.join(raiz, ".local", "fuentes", nombre));
    return { titulo: nombre.replace(/\.xlsx$/i, ""), hojas: await leerLibro(contenido) };
  } catch {
    throw new ErrorLectura("local-sin-archivo", `No se pudo leer .local/fuentes/${nombre}.`);
  }
}

/**
 * El lector de planillas y de Civitas. Con `desarrollo: false` (producción) solo se lee de Google: las
 * referencias de ejemplo y locales dan error.
 */
export function crearLector({ desarrollo, raiz = process.cwd() }: { desarrollo: boolean; raiz?: string }): Lector {
  return async (ref) => {
    if (ref === REFERENCIA_CIVITAS) return leerCivitas(hoyIso());
    if (esReferenciaDesarrollo(ref)) {
      if (!desarrollo) throw new ErrorLectura("solo-desarrollo", "Las planillas de ejemplo y locales solo se usan en desarrollo.");
      return ref.startsWith(PREFIJO_EJEMPLO) ? leerEjemplo(ref) : leerLocal(ref, raiz);
    }
    return leerPlanillaGoogle(ref);
  };
}

/** Solo en desarrollo: apunta cada fuente a sus planillas de ejemplo y las sincroniza. */
export async function cargarFuentesEjemplo(db: Ejecutor, raiz = process.cwd()) {
  // Solo las fuentes en uso (D-015).
  for (const f of FUENTES_PLANILLA.filter((x) => !FUENTES_RETIRADAS.includes(x.id))) await db.query("update fuentes set planillas = $2, activa = true, huella = null where id = $1", [f.id, referenciasEjemplo(f.id)]);
  return sincronizarTodas(db, crearLector({ desarrollo: true, raiz }));
}
