"use client";

import { useActionState } from "react";
import { LoaderCircle, RefreshCw, Save } from "lucide-react";
import { Aviso, CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO, CLASE_CONTROL } from "@/components/ui";
import { guardarFuenteAccion, sincronizarAccion, type EstadoSincronizacion } from "../actions";

function Resultado({ estado }: { estado: EstadoSincronizacion | null }) {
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

/** «Sincronizar ahora», de una fuente o de todas. */
export function BotonSincronizar({ fuente = "todas", primario = false, deshabilitado = false }: { fuente?: string; primario?: boolean; deshabilitado?: boolean }) {
  const [estado, accion, enviando] = useActionState(sincronizarAccion, null);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="fuente" value={fuente} />
      <button type="submit" disabled={enviando || deshabilitado} className={primario ? CLASE_BOTON_PRIMARIO : CLASE_BOTON_SECUNDARIO}>
        {enviando ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <RefreshCw aria-hidden="true" className="size-4" />}
        {enviando ? "Sincronizando…" : fuente === "todas" ? "Sincronizar todo ahora" : "Sincronizar ahora"}
      </button>
      <div aria-live="polite">
        <Resultado estado={estado} />
      </div>
    </form>
  );
}

/** Civitas: se usa o no. La conexión está en el entorno del servidor (D-010). */
export function FormCivitas({ usada, activa }: { usada: boolean; activa: boolean }) {
  const [estado, accion, enviando] = useActionState(guardarFuenteAccion, null);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="fuente" value="civitas" />
      <div className="flex items-start gap-2.5 text-sm">
        <input id="usar-civitas" type="checkbox" name="usar" defaultChecked={usada} className="mt-0.5 size-4 accent-primario" />
        <label htmlFor="usar-civitas">
          <strong className="block text-institucional">Tomar la nómina, las altas y las bajas de Civitas</strong>
          <span className="text-texto-secundario">Mientras esté tildada, las planillas de altas y bajas no se leen.</span>
        </label>
      </div>
      <div className="flex items-start gap-2.5 text-sm">
        <input id="activa-civitas" type="checkbox" name="activa" defaultChecked={activa} className="mt-0.5 size-4 accent-primario" />
        <label htmlFor="activa-civitas">
          <strong className="block text-institucional">Sincronizar automáticamente</strong>
          <span className="text-texto-secundario">Si la destildás, quedan los últimos datos leídos y no se vuelve a leer.</span>
        </label>
      </div>
      <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
        {enviando ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
        {enviando ? "Guardando y leyendo…" : "Guardar y sincronizar"}
      </button>
      <div aria-live="polite">
        <Resultado estado={estado} />
      </div>
    </form>
  );
}

/** Links de las planillas de una fuente, uno por línea, y si se sincroniza sola o está pausada. */
export function FormFuente({ fuente, planillas, activa, ayuda }: { fuente: string; planillas: string[]; activa: boolean; ayuda: string }) {
  const [estado, accion, enviando] = useActionState(guardarFuenteAccion, null);
  const enlace = (ref: string) => (/^[A-Za-z0-9_-]{20,}$/.test(ref) ? `https://docs.google.com/spreadsheets/d/${ref}` : ref);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="fuente" value={fuente} />
      <div>
        <label htmlFor={`planillas-${fuente}`} className="mb-1 block text-sm font-semibold text-institucional">
          Links de las planillas
        </label>
        <textarea
          id={`planillas-${fuente}`}
          name="planillas"
          rows={Math.max(2, planillas.length + 1)}
          defaultValue={planillas.map(enlace).join("\n")}
          placeholder="https://docs.google.com/spreadsheets/d/…"
          aria-describedby={`ayuda-planillas-${fuente}`}
          className={`${CLASE_CONTROL} py-2 font-mono text-xs`}
        />
        <p id={`ayuda-planillas-${fuente}`} className="mt-1.5 text-xs text-texto-secundario">
          {ayuda} Uno por línea. Dejalo vacío para dejar de usar la fuente.
        </p>
      </div>
      <div className="flex items-start gap-2.5 text-sm">
        <input id={`activa-${fuente}`} type="checkbox" name="activa" defaultChecked={activa} className="mt-0.5 size-4 accent-primario" />
        <label htmlFor={`activa-${fuente}`}>
          <strong className="block text-institucional">Sincronizar automáticamente</strong>
          <span className="text-texto-secundario">Si la destildás, quedan los últimos datos leídos y no se vuelve a leer.</span>
        </label>
      </div>
      <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
        {enviando ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
        {enviando ? "Guardando y leyendo…" : "Guardar y sincronizar"}
      </button>
      <div aria-live="polite">
        <Resultado estado={estado} />
      </div>
    </form>
  );
}
