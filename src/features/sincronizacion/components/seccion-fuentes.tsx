import Link from "next/link";
import { CircleAlert, CircleCheck, CircleDashed, CirclePause, type LucideIcon } from "lucide-react";
import { Tabla } from "@/components/graficos";
import { Aviso, TituloSeccion } from "@/components/ui";
import { FUENTES, type FuenteId } from "@/domain/fuentes";
import { fechaHora } from "@/lib/fechas";
import { numero } from "@/lib/formato";
import type { EstadoFuente, Sincronizacion } from "../consultas";
import { BotonSincronizar, FormCivitas, FormFuente } from "./fuentes";

/** Dónde se ve cada fuente en el tablero. */
export const PAGINA_DE_FUENTE: Record<FuenteId, string> = {
  civitas: "/dotacion",
  altas: "/movimientos",
  bajas: "/movimientos",
  reubicaciones: "/movimientos",
  controles: "/asistencia",
  licencias: "/asistencia",
  evaluaciones: "/evaluaciones",
  seleccion: "/seleccion",
  censo: "/censo",
};

const AYUDA: Partial<Record<FuenteId, string>> = {
  licencias: "Medicina Laboral arma una planilla por período: pegá todas. Si un parte aparece en dos, se cuenta una vez.",
  seleccion: "Una planilla por proceso de selección (relevamiento de CV, entrevistas en la Dirección).",
  evaluaciones: "La planilla con la hoja HISTORICO_EVALUACIONES y las hojas por período.",
};

type Estado = { texto: string; icono: LucideIcon; clase: string };
function estadoDe(f: EstadoFuente): Estado {
  if (f.desdeCivitas) {
    return f.estado === "error"
      ? { texto: "Civitas con error", icono: CircleAlert, clase: "bg-error-fondo text-error" }
      : { texto: "Desde Civitas", icono: CircleCheck, clase: "bg-exito-fondo text-exito" };
  }
  if (!f.planillas.length) return { texto: "Sin configurar", icono: CircleDashed, clase: "bg-neutro-fondo text-texto-secundario" };
  if (!f.activa) return { texto: "Pausada", icono: CirclePause, clase: "bg-neutro-fondo text-texto-secundario" };
  if (f.estado === "error") return { texto: "Con error", icono: CircleAlert, clase: "bg-error-fondo text-error" };
  if (f.estado === null) return { texto: "Sin leer todavía", icono: CircleDashed, clase: "bg-advertencia-fondo text-advertencia" };
  return { texto: "Al día", icono: CircleCheck, clase: "bg-exito-fondo text-exito" };
}

function Insignia({ estado }: { estado: Estado }) {
  const Icono = estado.icono;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${estado.clase}`}>
      <Icono aria-hidden="true" className="size-3.5" />
      {estado.texto}
    </span>
  );
}

const ESTADO_SINC: Record<string, string> = { ok: "Actualizada", "sin-cambios": "Sin cambios", error: "Error" };

export function SeccionFuentes({
  fuentes,
  historial,
  cuentaLectora,
  civitasConectada,
  desarrollo,
}: {
  fuentes: EstadoFuente[];
  historial: Sincronizacion[];
  cuentaLectora: string | null;
  civitasConectada: boolean;
  desarrollo: boolean;
}) {
  const configuradas = fuentes.filter((f) => f.planillas.length && f.activa).length;
  return (
    <section aria-labelledby="titulo-fuentes" className="space-y-4">
      <TituloSeccion id="titulo-fuentes">Fuentes automáticas</TituloSeccion>
      <p className="max-w-3xl text-sm text-texto-secundario">
        La nómina, las altas y las bajas pueden leerse directo de Civitas, con un usuario de solo lectura. Las planillas de Google que ya usa Capital Humano (altas, bajas, reubicaciones, controles, licencias, evaluaciones, selección y censo) se leen solas cada cierto tiempo, y también cuando apretás «Sincronizar».
        Se siguen cargando como hasta ahora; el tablero toma lo que haya. De cada planilla se guarda solo lo que usan los indicadores: nunca nombres, DNI, CUIL,
        contactos ni diagnósticos.
      </p>
      <BotonSincronizar primario deshabilitado={!configuradas} />

      {cuentaLectora ? (
        <Aviso tipo="info" titulo="Para que el tablero pueda leer una planilla, compartila como «Lector» con este correo:">
          <code className="rounded bg-superficie px-1.5 py-0.5 text-[13px] break-all text-institucional">{cuentaLectora}</code>
          <span className="mt-1 block">En Google Sheets: Compartir → pegá el correo → Lector → sin notificar. No hace falta que la planilla sea pública.</span>
        </Aviso>
      ) : (
        <Aviso tipo="advertencia" titulo="Falta conectar la cuenta de Google de la DIA">
          Sin ella no se pueden leer las planillas reales. Se conecta una vez con npm run google:autorizar (docs/fuentes.md, «Puesta en marcha»).
          {desarrollo ? " En desarrollo podés usar «ejemplo:<fuente>:0» o «local:<archivo>.xlsx» (un archivo de .local/fuentes/)." : ""}
        </Aviso>
      )}

      <ul className="grid gap-4 lg:grid-cols-2">
        {fuentes.map((f) => {
          const estado = estadoDe(f);
          return (
            <li key={f.id} className="flex min-w-0 flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[1.0625rem] font-bold text-institucional">{f.nombre}</h3>
                  <p className="text-[13px] text-texto-secundario">
                    {f.desdeCivitas ? (
                      <>Salen de Civitas, junto con la nómina, y se actualizan cada vez que se lee Civitas.</>
                    ) : (
                      <>
                        {f.descripcion} {f.id === "civitas" ? "Origen" : "Planilla"}: <span className="font-semibold">{f.planilla}</span>.
                      </>
                    )}
                  </p>
                </div>
                <Insignia estado={estado} />
              </div>

              {f.sincronizada_at ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-texto-secundario">Última lectura</dt>
                  <dd className="text-right font-semibold text-institucional tabular-nums">{fechaHora(f.sincronizada_at)}</dd>
                  <dt className="text-texto-secundario">{f.desdeCivitas
                      ? f.id === "altas"
                        ? "Altas de los últimos tres años"
                        : "Bajas de los últimos tres años"
                      : f.id === "censo" || f.id === "seleccion"
                        ? "Conteos guardados"
                        : f.id === "civitas"
                          ? "Agentes en el corte"
                          : "Registros"}</dt>
                  <dd className="text-right font-semibold text-institucional tabular-nums">{f.filas === null ? "—" : numero(f.filas)}</dd>
                </dl>
              ) : null}
              {f.id === "civitas" && !civitasConectada ? (
                <p className="text-sm text-advertencia">Falta configurar la conexión en el servidor (CIVITAS_SERVIDOR, CIVITAS_USUARIO y CIVITAS_CONTRASENA, docs/fuentes.md).</p>
              ) : null}
              {f.estado === "error" && f.mensaje ? <p className="text-sm text-error">{f.mensaje}</p> : null}
              {f.avisos.length ? (
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-advertencia">{f.avisos.length === 1 ? "1 aviso" : `${f.avisos.length} avisos`} de la última lectura</summary>
                  <ul className="mt-1 list-disc pl-5 text-texto">
                    {f.avisos.map((a, i) => (
                      <li key={i}>{a.mensaje}</li>
                    ))}
                  </ul>
                </details>
              ) : null}

              <div className="mt-auto flex flex-wrap items-start gap-3 border-t border-borde pt-3">
                {f.planillas.length && f.activa ? <BotonSincronizar fuente={f.id} /> : null}
                {f.estado ? (
                  <Link href={PAGINA_DE_FUENTE[f.id]} className="inline-flex min-h-11 items-center text-sm font-semibold text-primario underline-offset-4 hover:underline">
                    Ver en el tablero
                  </Link>
                ) : null}
              </div>
              {f.desdeCivitas ? null : (
              <details className="group">
                <summary className="cursor-pointer text-sm font-semibold text-institucional hover:text-primario">
                  {f.id === "civitas" ? "Configurar" : f.planillas.length ? `Cambiar planillas (${f.planillas.length})` : "Configurar planillas"}
                </summary>
                <div className="mt-3">
                  {f.id === "civitas" ? (
                    <FormCivitas usada={f.planillas.length > 0} activa={f.activa} />
                  ) : (
                    <FormFuente fuente={f.id} planillas={f.planillas} activa={f.activa} ayuda={AYUDA[f.id] ?? "Pegá el link de la planilla de Google Sheets."} />
                  )}
                </div>
              </details>
              )}
            </li>
          );
        })}
      </ul>

      {historial.length ? (
        <details className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta">
          <summary className="cursor-pointer text-sm font-semibold text-institucional">Últimas sincronizaciones</summary>
          <div className="mt-3">
            <Tabla
              columnas={[{ titulo: "Cuándo" }, { titulo: "Fuente" }, { titulo: "Cómo" }, { titulo: "Resultado" }, { titulo: "Registros", derecha: true }]}
              filas={historial.map((s) => [
                <span key="c" className="whitespace-nowrap">
                  {fechaHora(s.inicio)}
                </span>,
                FUENTES.find((x) => x.id === s.fuente)?.nombre ?? s.fuente,
                s.origen === "automatica" ? "Automática" : "Manual",
                <span key="r" className={s.estado === "error" ? "text-error" : undefined} title={s.mensaje ?? undefined}>
                  {s.estado ? ESTADO_SINC[s.estado] : "En curso o interrumpida"}
                </span>,
                s.filas === null ? "—" : numero(s.filas),
              ])}
            />
          </div>
        </details>
      ) : null}
    </section>
  );
}
