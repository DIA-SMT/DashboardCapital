"use client";

import { useActionState, useState, useTransition } from "react";
import { FileUp, FlaskConical, LoaderCircle, Save } from "lucide-react";
import { Aviso, CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO, CLASE_CONTROL } from "@/components/ui";
import { GRUPOS } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { cargarArchivoAccion, cargarEjemploAccion, guardarConvenioAccion, type EstadoCarga } from "../actions";

function Resultado({ estado }: { estado: EstadoCarga | null }) {
  if (!estado) return null;
  return (
    <div className="space-y-2">
      <Aviso tipo={estado.ok ? "exito" : "error"} titulo={estado.mensaje}>
        {estado.detalle?.length ? (
          <ul className="list-disc pl-5">
            {estado.detalle.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        ) : null}
      </Aviso>
      {estado.avisos?.length ? (
        <Aviso tipo="advertencia" titulo="Revisá estos avisos">
          <ul className="list-disc pl-5">
            {estado.avisos.map((a, i) => (
              <li key={i}>{a.mensaje}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}
    </div>
  );
}

/** Sube el export de Civitas (un corte) o la planilla vieja (varios cortes). */
export function FormCarga({ hoy }: { hoy: string }) {
  const [estado, accion, enviando] = useActionState(cargarArchivoAccion, null);
  const [nombre, setNombre] = useState("");
  return (
    <form action={accion} className="space-y-4">
      <div>
        <label htmlFor="archivo" className="mb-1 block text-sm font-semibold text-institucional">
          Archivo .xlsx
        </label>
        <input
          id="archivo"
          name="archivo"
          type="file"
          required
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => setNombre(e.target.files?.[0]?.name ?? "")}
          aria-describedby="ayuda-archivo"
          className="block w-full rounded-control border border-dashed border-borde-control/60 bg-fondo p-3 text-sm file:mr-3 file:rounded-control file:border-0 file:bg-primario file:px-3 file:py-2 file:text-sm file:font-semibold file:text-sobre-solido hover:file:bg-primario-oscuro"
        />
        <p id="ayuda-archivo" className="mt-1.5 text-xs text-texto-secundario">
          El export de la nómina de Civitas, o una hoja de la planilla vieja descargada como Excel. Si subís la planilla vieja completa, se importan todas sus hojas con
          fecha.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="fecha" className="mb-1 block text-sm font-semibold text-institucional">
            Fecha del corte
          </label>
          <input id="fecha" name="fecha" type="date" defaultValue={hoy} max={hoy} className={CLASE_CONTROL} aria-describedby="ayuda-fecha" />
          <p id="ayuda-fecha" className="mt-1.5 text-xs text-texto-secundario">
            El día en que se exportó la nómina.
          </p>
        </div>
        <div className="flex items-start gap-2.5 self-center text-sm">
          <input id="reemplazar" type="checkbox" name="reemplazar" className="mt-0.5 size-4 accent-primario" />
          <label htmlFor="reemplazar">
            <strong className="block text-institucional">Reemplazar si ya existe</strong>
            <span className="text-texto-secundario">Pisa el corte de esa misma fecha.</span>
          </label>
        </div>
      </div>
      <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
        {enviando ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <FileUp aria-hidden="true" className="size-4" />}
        {enviando ? `Procesando ${nombre}…` : "Cargar"}
      </button>
      <div aria-live="polite">
        <Resultado estado={estado} />
      </div>
    </form>
  );
}

/** Alta o cambio de un convenio del catálogo. */
export function FormConvenio({ codigo, nombre, grupo }: { codigo?: number; nombre?: string; grupo?: string | null }) {
  const [estado, accion, enviando] = useActionState(guardarConvenioAccion, null);
  const id = codigo ?? "nuevo";
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[6rem_1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor={`conv-codigo-${id}`} className="mb-1 block text-xs font-semibold text-texto-secundario">
            Código
          </label>
          <input id={`conv-codigo-${id}`} name="codigo" type="number" min={0} max={9999} required defaultValue={codigo} readOnly={codigo !== undefined} className={CLASE_CONTROL} />
        </div>
        <div>
          <label htmlFor={`conv-nombre-${id}`} className="mb-1 block text-xs font-semibold text-texto-secundario">
            Nombre
          </label>
          <input id={`conv-nombre-${id}`} name="nombre" required maxLength={80} defaultValue={nombre} className={CLASE_CONTROL} />
        </div>
        <div>
          <label htmlFor={`conv-grupo-${id}`} className="mb-1 block text-xs font-semibold text-texto-secundario">
            Se cuenta como
          </label>
          <select id={`conv-grupo-${id}`} name="grupo" defaultValue={grupo ?? ""} className={CLASE_CONTROL}>
            <option value="">No se cuenta en la dotación</option>
            {GRUPOS.map((g) => (
              <option key={g} value={g}>
                {nombrePropio(g)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={enviando} className={CLASE_BOTON_SECUNDARIO}>
          <Save aria-hidden="true" className="size-4" />
          Guardar
        </button>
      </div>
      <div aria-live="polite">{estado ? <Aviso tipo={estado.ok ? "exito" : "error"} titulo={estado.mensaje} /> : null}</div>
    </form>
  );
}

/** Solo en modo local: carga datos inventados para ver el tablero funcionando. */
export function BotonEjemplo() {
  const [estado, setEstado] = useState<EstadoCarga | null>(null);
  const [pendiente, iniciar] = useTransition();
  return (
    <div className="space-y-3">
      <button type="button" disabled={pendiente} onClick={() => iniciar(async () => setEstado(await cargarEjemploAccion()))} className={CLASE_BOTON_SECUNDARIO}>
        {pendiente ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <FlaskConical aria-hidden="true" className="size-4" />}
        {pendiente ? "Cargando…" : "Cargar datos de ejemplo"}
      </button>
      <div aria-live="polite">{estado ? <Aviso tipo={estado.ok ? "exito" : "error"} titulo={estado.mensaje} /> : null}</div>
    </div>
  );
}
