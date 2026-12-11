"use client";

import { useActionState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { Aviso, CLASE_BOTON_PRIMARIO, CLASE_CONTROL } from "@/components/ui";
import { LARGO_MAXIMO_INDICACIONES } from "@/features/migue/limites";
import { generarInformeAccion } from "../actions";
import { TEMAS } from "../alcance";

/** El pedido de un informe: tema, período, secretaría y qué destacar. */
export function FormInforme({ anios, secretarias }: { anios: number[]; secretarias: string[] }) {
  const [estado, generar, generando] = useActionState(generarInformeAccion, null);
  return (
    <form action={generar} className="space-y-5" aria-describedby={estado ? "error-informe" : undefined}>
      {estado ? (
        <div id="error-informe">
          <Aviso tipo="error">{estado.error}</Aviso>
        </div>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-institucional">Tema</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(TEMAS).map(([valor, texto], i) => (
            <label
              key={valor}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-borde bg-superficie px-3.5 py-2.5 text-sm text-texto has-checked:border-primario has-checked:bg-superficie-azul has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primario"
            >
              <input type="radio" name="tema" value={valor} defaultChecked={i === 0} className="size-4 accent-primario focus-visible:outline-none" />
              {valor === "general" ? `${texto} (nómina, altas y bajas y auditorías)` : texto}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="informe-anio" className="block text-sm font-semibold text-institucional">
            Período
          </label>
          <select id="informe-anio" name="anio" defaultValue="" className={CLASE_CONTROL} aria-describedby="ayuda-anio">
            <option value="">Últimos 12 meses con datos</option>
            {anios.map((a) => (
              <option key={a} value={a}>
                Año {a}
              </option>
            ))}
          </select>
          <p id="ayuda-anio" className="text-xs text-texto-secundario">
            Para altas y bajas y auditorías. La nómina es la del último corte.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="informe-secretaria" className="block text-sm font-semibold text-institucional">
            Secretaría
          </label>
          <select id="informe-secretaria" name="secretaria" defaultValue="" className={CLASE_CONTROL}>
            <option value="">Todas</option>
            {secretarias.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="informe-indicaciones" className="block text-sm font-semibold text-institucional">
          Qué querés que destaque <span className="font-normal text-texto-secundario">(opcional)</span>
        </label>
        <textarea
          id="informe-indicaciones"
          name="indicaciones"
          rows={3}
          maxLength={LARGO_MAXIMO_INDICACIONES}
          placeholder="Por ejemplo: el ausentismo por secretaría, o las bajas por jubilación."
          className={`${CLASE_CONTROL} min-h-24 resize-y py-2.5`}
          aria-describedby="ayuda-indicaciones"
        />
        <p id="ayuda-indicaciones" className="text-xs text-texto-secundario">
          Sin datos de personas: el informe es de cifras de la nómina.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={generando} className={CLASE_BOTON_PRIMARIO}>
          {generando ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden="true" className="size-4" />}
          {generando ? "Migue está redactando…" : "Generar informe"}
        </button>
        {generando ? (
          <p role="status" className="text-sm text-texto-secundario">
            Puede tardar hasta un minuto.
          </p>
        ) : null}
      </div>
    </form>
  );
}
