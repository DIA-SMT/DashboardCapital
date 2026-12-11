// Motor de sincronización. Sin `server-only` ni alias `@/`: lo usan la app (botón y cron), el
// script de sincronización y los tests. Quién lee las planillas se inyecta (`Lector`), así se
// prueba sin Google.
import { createHash } from "node:crypto";
import type { Ejecutor } from "../../lib/db/esquema.ts";
import { log } from "../../lib/log.ts";
import { completarDatosPersonales, interpretarCivitas, type DatosPersonales } from "../../domain/civitas.ts";
import type { Aviso } from "../../domain/corte.ts";
import { FUENTES, FUENTES_RETIRADAS, FuenteIncompatible, interpretarFuente, type Datos, type FuenteId, type Libro } from "../../domain/fuentes.ts";
import { fecha as formatoFecha, hoyIso } from "../../lib/fechas.ts";
import { guardarCorte } from "../carga/importar.ts";

/** Lee una planilla a partir de su referencia (ID de Google Sheets, «ejemplo:…», «local:…»). */
export type Lector = (referencia: string) => Promise<Libro>;

/**
 * Cambia cuando cambia cómo se interpretan las planillas: entra en la huella, así la próxima
 * sincronización vuelve a escribir los datos aunque las planillas no hayan cambiado.
 */
export const VERSION_INTERPRETACION = 3;

export type Estado = "ok" | "sin-cambios" | "error";

export interface ResultadoSincronizacion {
  fuente: FuenteId;
  estado: Estado | "sin-configurar";
  filas: number;
  mensaje: string;
  avisos: Aviso[];
}

/** Un error con mensaje apto para mostrar (no incluye datos de la planilla). */
export class ErrorLectura extends Error {
  readonly clave: string;
  constructor(clave: string, mensaje: string) {
    super(mensaje);
    this.name = "ErrorLectura";
    this.clave = clave;
  }
}

/** Reemplaza los datos de una fuente. Va dentro de la transacción de quien llama. */
export async function guardarDatos(db: Ejecutor, datos: Datos, avisos: Aviso[] = []): Promise<number> {
  const json = (filas: unknown[]) => JSON.stringify(filas);
  switch (datos.fuente) {
    case "civitas": {
      // Un corte por mes (D-010): el de Civitas del mes en curso se reemplaza. Un corte subido a
      // mano no se toca.
      await db.query("delete from cortes where origen = 'civitas' and date_trunc('month', fecha) = date_trunc('month', $1::date)", [datos.fecha]);
      const [manual] = await db.query("select 1 from cortes where fecha = $1", [datos.fecha]);
      if (manual) {
        throw new ErrorLectura("civitas-corte-manual", `Ya hay un corte subido a mano con fecha ${formatoFecha(datos.fecha)}. Borralo en Datos si querés que lo reemplace el de Civitas.`);
      }
      await guardarCorte(db, { fecha: datos.fecha, archivo: "Civitas (sincronización)", agentes: datos.filas, avisos, origen: "civitas" });
      await db.query("delete from movimientos");
      await db.query("insert into movimientos select * from jsonb_populate_recordset(null::movimientos, $1::text::jsonb)", [json(datos.movimientos)]);
      break;
    }
    case "altas":
    case "bajas": {
      const tipo = datos.fuente === "altas" ? "alta" : "baja";
      await db.query("delete from movimientos where tipo = $1", [tipo]);
      await db.query("insert into movimientos select * from jsonb_populate_recordset(null::movimientos, $1::text::jsonb)", [json(datos.filas)]);
      break;
    }
    case "reubicaciones":
      await db.query("delete from reubicaciones");
      await db.query(
        `insert into reubicaciones (legajo, convenio, sexo, edad, origen, destino, secretaria_origen, secretaria_destino, motivo, estado, solicita, fecha_inicio, fecha_instrumento)
         select legajo, convenio, sexo, edad, origen, destino, secretaria_origen, secretaria_destino, motivo, estado, solicita, fecha_inicio, fecha_instrumento
         from jsonb_populate_recordset(null::reubicaciones, $1::text::jsonb)`,
        [json(datos.filas)],
      );
      break;
    case "controles":
      await db.query("delete from controles");
      await db.query(
        `insert into controles (fecha, hora, turno, tipo, lugar, reparticion_codigo, reparticion, secretaria, auditados, presentes, ausentes, cumplio_horario, fin_de_semana, novedades)
         select fecha, hora, turno, tipo, lugar, reparticion_codigo, reparticion, secretaria, auditados, presentes, ausentes, cumplio_horario, fin_de_semana, novedades
         from jsonb_populate_recordset(null::controles, $1::text::jsonb)`,
        [json(datos.filas)],
      );
      break;
    case "licencias":
      await db.query("delete from licencias");
      await db.query(
        `insert into licencias (reparticion, codigo, tipo, fecha_parte, desde, hasta, dias, horas)
         select reparticion, codigo, tipo, fecha_parte, desde, hasta, dias, horas from jsonb_populate_recordset(null::licencias, $1::text::jsonb)`,
        [json(datos.filas)],
      );
      break;
    case "evaluaciones":
      await db.query("delete from evaluaciones");
      await db.query("insert into evaluaciones select * from jsonb_populate_recordset(null::evaluaciones, $1::text::jsonb)", [json(datos.filas)]);
      break;
    case "censo":
    case "seleccion":
      await db.query("delete from conteos where fuente = $1", [datos.fuente]);
      await db.query(
        `insert into conteos (fuente, grupo, dimension, categoria, cantidad)
         select $1, grupo, dimension, categoria, cantidad from jsonb_populate_recordset(null::conteos, $2::text::jsonb)`,
        [datos.fuente, json(datos.filas)],
      );
      break;
  }
  return datos.filas.length;
}

/**
 * Sincroniza una fuente: lee sus planillas, y si cambiaron desde la última vez, reemplaza sus
 * datos. Deja el resultado en `fuentes` y en el registro de `sincronizaciones`. No lanza errores
 * de lectura o de formato: quedan como estado «error» con un mensaje para Capital Humano.
 */
export async function sincronizarFuente(
  db: Ejecutor,
  fuente: FuenteId,
  lector: Lector,
  { origen = "manual", forzar = false, hoy = hoyIso() }: { origen?: "automatica" | "manual"; forzar?: boolean; hoy?: string } = {},
): Promise<ResultadoSincronizacion> {
  const [config] = await db.query<{ planillas: string[]; activa: boolean; huella: string | null; estado: Estado | null }>(
    "select planillas, activa, huella, estado from fuentes where id = $1",
    [fuente],
  );
  if (!config || !config.planillas.length || !config.activa) {
    return { fuente, estado: "sin-configurar", filas: 0, mensaje: "No tiene planillas configuradas o está pausada.", avisos: [] };
  }
  // Con Civitas en uso, las altas y bajas salen de ahí: las planillas no las pisan (D-010).
  if ((fuente === "altas" || fuente === "bajas") && (await civitasEnUso(db))) {
    return { fuente, estado: "sin-configurar", filas: 0, mensaje: "Las altas y bajas salen de Civitas: esta planilla no se lee.", avisos: [] };
  }
  const [{ id: registro }] = await db.query<{ id: number }>("insert into sincronizaciones (fuente, origen) values ($1, $2) returning id", [fuente, origen]);

  let resultado: ResultadoSincronizacion;
  let huella: string | null = config.huella;
  try {
    const libros: Libro[] = [];
    for (const ref of config.planillas) libros.push(await lector(ref));
    // En Civitas entran el mes (al empezar uno nuevo se arma su corte aunque nada haya cambiado) y
    // los cortes subidos a mano, de donde salen los datos personales.
    const manuales =
      fuente === "civitas"
        ? (await db.query<{ m: string }>("select count(*) || '/' || coalesce(max(cargado_at)::text, '') as m from cortes where origen = 'archivo'"))[0].m
        : "";
    huella = createHash("sha256")
      .update(`v${VERSION_INTERPRETACION}`)
      .update(fuente === "civitas" ? `${hoy.slice(0, 7)}|${manuales}` : "")
      .update(JSON.stringify(libros))
      .digest("hex");
    if (!forzar && huella === config.huella && config.estado !== "error") {
      const [{ filas }] = await db.query<{ filas: number | null }>("select filas from fuentes where id = $1", [fuente]);
      const igual = fuente === "civitas" ? "Civitas no cambió desde la última lectura." : "Las planillas no cambiaron desde la última vez.";
      resultado = { fuente, estado: "sin-cambios", filas: filas ?? 0, mensaje: igual, avisos: [] };
    } else {
      let datos: Datos;
      let avisos: Aviso[];
      let mensaje: (filas: number) => string;
      if (fuente === "civitas") {
        const contados = await db.query<{ codigo: number }>("select codigo from convenios where grupo is not null");
        // Lo que Civitas no tiene sale del último corte subido a mano de cada legajo.
        const anteriores = await db.query<DatosPersonales>(
          `select distinct on (a.legajo) a.legajo, a.sexo, to_char(a.fecha_nacimiento, 'YYYY-MM-DD') as fecha_nacimiento, a.localidad,
                  a.tipo_titulo, a.nivel_titulo, a.titulo, a.funcion
             from agentes_corte a join cortes c on c.id = a.corte_id
            where c.origen = 'archivo'
            order by a.legajo, c.fecha desc`,
        );
        const [{ ultimo }] = await db.query<{ ultimo: string | null }>("select to_char(max(fecha), 'YYYY-MM-DD') as ultimo from cortes where origen = 'archivo'");
        const r = completarDatosPersonales(interpretarCivitas(libros, hoy, new Set(contados.map((c) => c.codigo))), anteriores, ultimo);
        datos = { fuente, fecha: r.fecha, filas: r.agentes, movimientos: r.movimientos };
        avisos = r.avisos;
        const altas = r.movimientos.filter((m) => m.tipo === "alta").length;
        const cant = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-AR")} ${n === 1 ? uno : varios}`;
        mensaje = (n) =>
          `Corte del ${formatoFecha(r.fecha)} con ${cant(n, "agente", "agentes")}, más ${cant(altas, "alta", "altas")} y ${cant(r.movimientos.length - altas, "baja", "bajas")}.`;
      } else {
        ({ datos, avisos } = interpretarFuente(fuente, libros));
        mensaje = (n) => `Se cargaron ${n.toLocaleString("es-AR")} ${fuente === "censo" || fuente === "seleccion" ? "conteos" : "registros"}.`;
      }
      const filas = await db.transaccion(async (tx) => {
        // Si el cron y el botón coinciden, el segundo espera al primero en vez de duplicar filas.
        await tx.query("select pg_advisory_xact_lock(hashtext($1))", [`sincronizacion:${fuente}`]);
        return guardarDatos(tx, datos, avisos);
      });
      resultado = { fuente, estado: "ok", filas, mensaje: mensaje(filas), avisos };
    }
  } catch (error) {
    // Los errores conocidos tienen un mensaje para mostrar; el resto se registra sin detalles.
    const conocido = error instanceof FuenteIncompatible || error instanceof ErrorLectura;
    huella = config.huella;
    resultado = {
      fuente,
      estado: "error",
      filas: 0,
      mensaje: conocido ? error.message : "Falló la sincronización. Revisá el registro del servidor.",
      avisos: [],
    };
    log("sincronizacion.fallo", { fuente, error: error instanceof Error ? error.name : "desconocido", conocido });
  }

  await db.query(
    `update fuentes set sincronizada_at = now(), estado = $2, mensaje = $3, huella = $4,
       filas = case when $2 = 'error' then filas else $5 end,
       avisos = case when $2 = 'ok' then $6::text::jsonb else avisos end
     where id = $1`,
    [fuente, resultado.estado, resultado.mensaje, huella, resultado.filas, JSON.stringify(resultado.avisos)],
  );
  await db.query("update sincronizaciones set fin = now(), estado = $2, filas = $3, mensaje = $4 where id = $1", [
    registro,
    resultado.estado,
    resultado.filas,
    resultado.mensaje,
  ]);
  log("sincronizacion.fin", { fuente, origen, estado: resultado.estado, filas: resultado.filas });
  return resultado;
}

/** Si Civitas está configurada y activa. */
export async function civitasEnUso(db: Ejecutor): Promise<boolean> {
  const [f] = await db.query<{ si: boolean }>("select activa and cardinality(planillas) > 0 as si from fuentes where id = 'civitas'");
  return Boolean(f?.si);
}

/** Sincroniza todas las fuentes configuradas, una por una. */
export async function sincronizarTodas(db: Ejecutor, lector: Lector, opciones: { origen?: "automatica" | "manual"; forzar?: boolean; hoy?: string } = {}) {
  const orden = (id: FuenteId) => FUENTES.findIndex((f) => f.id === id);
  const fuentes = (await db.query<{ id: FuenteId }>("select id from fuentes where activa and cardinality(planillas) > 0"))
    .filter((f) => !FUENTES_RETIRADAS.includes(f.id))
    .sort((a, b) => orden(a.id) - orden(b.id));
  const resultados: ResultadoSincronizacion[] = [];
  for (const f of fuentes) resultados.push(await sincronizarFuente(db, f.id, lector, opciones));
  return resultados;
}
