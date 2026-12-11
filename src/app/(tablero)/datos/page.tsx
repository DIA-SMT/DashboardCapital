import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { Tabla } from "@/components/graficos";
import { Aviso, CONTENEDOR, EncabezadoPagina, Panel, TituloSeccion } from "@/components/ui";
import { nombrePropio } from "@/domain/nombres";
import { borrarCorteAccion } from "@/features/carga/actions";
import { BotonEjemplo, FormCarga, FormConvenio } from "@/features/carga/components/formularios";
import { convenios, cortesCargados, resumenHistorico } from "@/features/carga/consultas";
import { SeccionFuentes } from "@/features/sincronizacion/components/seccion-fuentes";
import { conexionCivitas } from "@/features/sincronizacion/civitas";
import { cuentaLectora } from "@/features/sincronizacion/google";
import { estadoFuentes, ultimasSincronizaciones } from "@/features/sincronizacion/consultas";
import { conBase } from "@/lib/db";
import { entorno } from "@/lib/entorno";
import { fecha as formatoFecha, fechaHora, hoyIso } from "@/lib/fechas";
import { numero } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Datos" };

export default async function PaginaDatos() {
  await exigirUsuario();
  const { cortes, catalogo, historico, fuentes, sincronizaciones } = await conBase(async (q) => ({
    cortes: await cortesCargados(q),
    catalogo: await convenios(q),
    historico: await resumenHistorico(q),
    fuentes: await estadoFuentes(q),
    sincronizaciones: await ultimasSincronizaciones(q),
  }));
  const local = entorno.modoLocal && !entorno.produccion;

  return (
    <div className={`${CONTENEDOR} space-y-8 pt-8`}>
      <EncabezadoPagina
        antetitulo="Datos"
        titulo="Datos del tablero"
        descripcion="La nómina se puede leer sola de Civitas o subir acá cada vez que se exporta. El resto de las planillas de Capital Humano se leen solas desde Google Sheets (abajo, en Fuentes automáticas)."
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel titulo="Subir un corte" detalle="Export de la nómina de Civitas en Excel (.xlsx)" className="lg:col-span-3">
          <FormCarga hoy={hoyIso()} />
        </Panel>
        <Panel titulo="Cómo se cuenta" className="lg:col-span-2">
          <ul className="list-disc space-y-2 pl-5 text-sm text-texto">
            <li>
              Cada archivo es un <strong>corte</strong>: la foto de la nómina en una fecha. Con Civitas en uso, queda un corte por mes.
            </li>
            <li>
              La <strong>dotación</strong> son los agentes cuyo convenio se cuenta (planta permanente, contratados, docentes, funcionarios, gabinete y temporarios). Proceso de
              baja y adscriptos quedan afuera; se cambia abajo, en Convenios.
            </li>
            <li>Las altas y bajas se calculan comparando los legajos de un corte con los del anterior.</li>
            <li>No se guardan nombres, CUIL, domicilios ni teléfonos: solo lo que usan los indicadores.</li>
          </ul>
          {local ? (
            <div className="mt-5 border-t border-borde pt-4">
              <p className="mb-3 text-sm text-texto-secundario">Base local de desarrollo: podés cargar datos inventados para ver el tablero.</p>
              <BotonEjemplo />
            </div>
          ) : null}
        </Panel>
      </div>

      <section aria-labelledby="titulo-cortes" className="space-y-4">
        <TituloSeccion id="titulo-cortes">Cortes cargados</TituloSeccion>
        {cortes.length ? (
          <Tabla
            columnas={[
              { titulo: "Fecha" },
              { titulo: "Agentes", derecha: true },
              { titulo: "En dotación", derecha: true },
              { titulo: "Archivo" },
              { titulo: "Cargado" },
              { titulo: "Avisos" },
              { titulo: "" },
            ]}
            filas={cortes.map((c) => [
              <strong key="f" className="text-institucional">
                {formatoFecha(c.fecha)}
              </strong>,
              numero(c.filas),
              numero(c.en_dotacion),
              <span key="a" className="block max-w-56 truncate" title={c.archivo}>
                {c.archivo}
              </span>,
              <span key="c" className="whitespace-nowrap text-texto-secundario">
                {fechaHora(c.cargado_at)}
              </span>,
              c.avisos.length ? (
                <details key="v" className="max-w-sm">
                  <summary className="cursor-pointer font-semibold text-advertencia">{c.avisos.length === 1 ? "1 aviso" : `${c.avisos.length} avisos`}</summary>
                  <ul className="mt-1 list-disc pl-4 text-xs whitespace-normal">
                    {c.avisos.map((a, i) => (
                      <li key={i}>{a.mensaje}</li>
                    ))}
                  </ul>
                </details>
              ) : (
                <span key="v" className="text-texto-secundario">
                  Ninguno
                </span>
              ),
              <details key="b" className="relative">
                <summary className="inline-flex cursor-pointer items-center gap-1 rounded-control px-2 py-1 text-xs font-semibold text-error hover:bg-error-fondo">
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  Borrar
                </summary>
                <form action={borrarCorteAccion} className="mt-1 flex items-center gap-2 text-xs whitespace-nowrap">
                  <input type="hidden" name="id" value={c.id} />
                  ¿Seguro?
                  <button type="submit" className="rounded-control bg-error px-2 py-1 font-semibold text-sobre-solido hover:bg-error-hover">
                    Sí, borrar el corte
                  </button>
                </form>
              </details>,
            ])}
          />
        ) : (
          <p className="text-sm text-texto-secundario">Todavía no se cargó ningún corte.</p>
        )}
        {historico.length ? (
          <p className="text-sm text-texto-secundario">
            Series históricas de la planilla:{" "}
            {historico
              .map((h) => `${h.dimension === "convenio" ? "por convenio" : "por secretaría"} del ${formatoFecha(h.desde)} al ${formatoFecha(h.hasta)} (${h.fechas} fechas)`)
              .join("; ")}
            .
          </p>
        ) : null}
      </section>

      <SeccionFuentes fuentes={fuentes} historial={sincronizaciones} cuentaLectora={cuentaLectora()} civitasConectada={conexionCivitas() !== null} desarrollo={local} />

      <section aria-labelledby="titulo-convenios" className="space-y-4">
        <TituloSeccion id="titulo-convenios">Convenios</TituloSeccion>
        <p className="max-w-3xl text-sm text-texto-secundario">
          Reemplaza la hoja GUIAS: cada código de convenio de Civitas y el grupo con el que se cuenta. Si aparece un código nuevo, se avisa al cargar y queda fuera de la
          dotación hasta que lo clasifiques.
        </p>
        {catalogo.desconocidos.length ? (
          <Aviso tipo="advertencia" titulo="Códigos del último corte que no están en el catálogo">
            <ul className="list-disc pl-5">
              {catalogo.desconocidos.map((d) => (
                <li key={d.codigo ?? "sin"}>
                  {d.codigo === null ? "Sin código" : `Código ${d.codigo}`}: {numero(d.agentes)} agentes
                </li>
              ))}
            </ul>
          </Aviso>
        ) : null}
        <Tabla
          columnas={[{ titulo: "Código", derecha: true }, { titulo: "Nombre" }, { titulo: "Se cuenta como" }, { titulo: "Agentes en el último corte", derecha: true }]}
          filas={catalogo.catalogo.map((c) => [
            c.codigo,
            nombrePropio(c.nombre),
            c.grupo ? nombrePropio(c.grupo) : <span className="text-texto-secundario">No se cuenta</span>,
            numero(c.agentes),
          ])}
        />
        <Panel titulo="Agregar o cambiar un convenio" detalle="Con el mismo código se actualiza el existente.">
          <FormConvenio />
        </Panel>
      </section>
    </div>
  );
}
