// Guarda cortes y series en la base. Sin `server-only` ni alias `@/`: lo usan la app (Datos),
// el script `importar:planilla` y los tests de integración.
import type { Ejecutor } from "../../lib/db/esquema.ts";
import { ErrorImportacion, esHojaDeCorte, fechaDeNombreHoja, interpretarCorte, type AgenteCorte, type Aviso } from "../../domain/corte.ts";
import { dimensionDeHoja, interpretarSerieAncha, type PuntoHistorico } from "../../domain/historico.ts";
import type { Hoja } from "../../domain/datos-ejemplo.ts";

export interface ResultadoCorte {
  fecha: string;
  agentes: number;
  enDotacion: number;
  avisos: Aviso[];
  reemplazado: boolean;
}

/**
 * Guarda un corte. Si ya hay uno con esa fecha, lo reemplaza solo con `reemplazar`.
 * Agrega a los avisos los códigos de convenio que no están en el catálogo.
 */
export async function guardarCorte(
  db: Ejecutor,
  {
    fecha,
    archivo,
    agentes,
    avisos,
    reemplazar = false,
    origen = "archivo",
  }: { fecha: string; archivo: string; agentes: AgenteCorte[]; avisos: Aviso[]; reemplazar?: boolean; origen?: "archivo" | "civitas" },
): Promise<ResultadoCorte> {
  return db.transaccion(async (tx) => {
    const conocidos = await tx.query<{ codigo: number; grupo: string | null }>("select codigo, grupo from convenios");
    const grupo = new Map(conocidos.map((c) => [c.codigo, c.grupo]));
    const desconocidos = new Map<number, number>();
    let enDotacion = 0;
    for (const a of agentes) {
      if (a.convenio_codigo === null || !grupo.has(a.convenio_codigo)) {
        const k = a.convenio_codigo ?? -1;
        desconocidos.set(k, (desconocidos.get(k) ?? 0) + 1);
      } else if (grupo.get(a.convenio_codigo)) enDotacion++;
    }
    const todos = [...avisos];
    if (desconocidos.size) {
      const lista = [...desconocidos].map(([c, n]) => `${c < 0 ? "sin código" : c} (${n})`).join(", ");
      todos.push({
        clave: "convenios-desconocidos",
        mensaje: `Hay convenios que no están en el catálogo y no se cuentan en la dotación: ${lista}. Agregalos en Datos → Convenios.`,
      });
    }

    const [existente] = await tx.query<{ id: number }>("select id from cortes where fecha = $1", [fecha]);
    if (existente && !reemplazar) {
      throw new ErrorImportacion("corte-existente", `Ya hay un corte del ${fecha.split("-").reverse().join("/")}. Marcá «Reemplazar» para pisarlo.`);
    }
    if (existente) await tx.query("delete from cortes where id = $1", [existente.id]);
    const [{ id }] = await tx.query<{ id: number }>(
      "insert into cortes (fecha, archivo, filas, avisos, origen) values ($1, $2, $3, $4::text::jsonb, $5) returning id",
      [fecha, archivo.slice(0, 200), agentes.length, JSON.stringify(todos), origen],
    );
    // Una sola sentencia para los ~4.500 agentes: el JSON se expande a filas en la base.
    await tx.query(
      "insert into agentes_corte select * from jsonb_populate_recordset(null::agentes_corte, $1::text::jsonb)",
      [JSON.stringify(agentes.map((a) => ({ corte_id: id, ...a })))],
    );
    return { fecha, agentes: agentes.length, enDotacion, avisos: todos, reemplazado: Boolean(existente) };
  });
}

/** Inserta o actualiza puntos de las series históricas. */
export async function guardarSeries(db: Ejecutor, puntos: PuntoHistorico[]): Promise<number> {
  if (!puntos.length) return 0;
  await db.query(
    `insert into series_historicas (fecha, dimension, categoria, cantidad)
     select fecha, dimension, categoria, cantidad from jsonb_populate_recordset(null::series_historicas, $1::text::jsonb)
     on conflict (fecha, dimension, categoria) do update set cantidad = excluded.cantidad`,
    [JSON.stringify(puntos)],
  );
  return puntos.length;
}

export interface ResultadoPlanilla {
  cortes: ResultadoCorte[];
  omitidos: { hoja: string; motivo: string }[];
  puntosHistoricos: number;
}

/**
 * Importa la planilla vieja completa: cada hoja con fecha en el nombre es un corte, y CANTIDAD
 * AGENTES y POR SECRETARIA son las series históricas. El resto (GUIAS, MODELO…) se ignora.
 * Un corte que ya existe se saltea, salvo con `reemplazar`.
 */
export async function importarPlanilla(db: Ejecutor, hojas: Hoja[], { archivo, reemplazar = false }: { archivo: string; reemplazar?: boolean }): Promise<ResultadoPlanilla> {
  const resultado: ResultadoPlanilla = { cortes: [], omitidos: [], puntosHistoricos: 0 };
  // Hojas sin año («25-11»): se toma el año de la primera hoja con fecha completa y, si así quedan
  // después de ella, el año anterior (las hojas están en orden).
  const conAnio = hojas.map((h) => fechaDeNombreHoja(h.nombre)).find(Boolean);
  for (const hoja of hojas) {
    const dimension = dimensionDeHoja(hoja.nombre);
    if (dimension) {
      resultado.puntosHistoricos += await guardarSeries(db, interpretarSerieAncha(hoja.filas, dimension));
      continue;
    }
    let fecha = fechaDeNombreHoja(hoja.nombre);
    if (!fecha && conAnio) {
      const tentativa = fechaDeNombreHoja(hoja.nombre, +conAnio.slice(0, 4));
      fecha = tentativa && tentativa > conAnio ? fechaDeNombreHoja(hoja.nombre, +conAnio.slice(0, 4) - 1) : tentativa;
    }
    if (!fecha) continue;
    if (!esHojaDeCorte(hoja.filas)) {
      resultado.omitidos.push({ hoja: hoja.nombre, motivo: "no tiene las columnas «Legajo» y «Conv»" });
      continue;
    }
    try {
      const { agentes, avisos } = interpretarCorte(hoja.filas, fecha);
      resultado.cortes.push(await guardarCorte(db, { fecha, archivo: `${archivo} · ${hoja.nombre}`, agentes, avisos, reemplazar }));
    } catch (error) {
      if (!(error instanceof ErrorImportacion)) throw error;
      resultado.omitidos.push({ hoja: hoja.nombre, motivo: error.message });
    }
  }
  return resultado;
}
