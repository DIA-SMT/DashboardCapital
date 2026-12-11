"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { GRUPOS } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { CLASE_CONTROL } from "@/components/ui";
import { fecha as formatoFecha } from "@/lib/fechas";

interface Props {
  cortes: { fecha: string }[];
  secretarias: string[];
  reparticiones: { codigo: number; nombre: string; secretaria: string | null }[];
  valores: { corte: string; secretaria: string | null; reparticion: number | null; grupo: string | null };
  /** Evolución no usa el selector de corte: muestra todos. */
  conCorte?: boolean;
}

/**
 * Filtros en una fila arriba de los gráficos. Cada cambio actualiza la URL (los links con
 * filtro se pueden compartir). Sin JavaScript, el formulario funciona con el botón «Aplicar».
 */
export function BarraFiltros({ cortes, secretarias, reparticiones, valores, conCorte = true }: Props) {
  const router = useRouter();
  const ruta = usePathname();
  const [pendiente, iniciar] = useTransition();

  function aplicar(form: HTMLFormElement, cambio?: string) {
    const datos = new FormData(form);
    // Al cambiar de secretaría, la repartición elegida puede no pertenecerle.
    if (cambio === "secretaria") datos.delete("reparticion");
    const u = new URLSearchParams();
    for (const [k, v] of datos) if (typeof v === "string" && v) u.set(k, v);
    if (conCorte && u.get("corte") === cortes[0]?.fecha) u.delete("corte");
    const q = u.toString();
    iniciar(() => router.push(q ? `${ruta}?${q}` : ruta, { scroll: false }));
  }

  const repsVisibles = valores.secretaria ? reparticiones.filter((r) => r.secretaria === valores.secretaria) : reparticiones;
  const hayFiltros = Boolean(valores.secretaria || valores.reparticion || valores.grupo);

  return (
    <form
      method="get"
      action={ruta}
      onChange={(e) => aplicar(e.currentTarget, (e.target as unknown as HTMLSelectElement).name)}
      onSubmit={(e) => {
        e.preventDefault();
        aplicar(e.currentTarget);
      }}
      className="grid grid-cols-1 gap-3 rounded-tarjeta border border-borde bg-superficie p-3 shadow-tarjeta sm:grid-cols-2 lg:flex lg:items-end"
      aria-label="Filtros del tablero"
    >
      {conCorte ? (
        <Campo etiqueta="Corte" id="f-corte">
          <select id="f-corte" name="corte" defaultValue={valores.corte} key={valores.corte} className={CLASE_CONTROL}>
            {cortes.map((c, i) => (
              <option key={c.fecha} value={c.fecha}>
                {formatoFecha(c.fecha)}
                {i === 0 ? " (último)" : ""}
              </option>
            ))}
          </select>
        </Campo>
      ) : null}
      <Campo etiqueta="Secretaría" id="f-secretaria" ancho>
        <select id="f-secretaria" name="secretaria" defaultValue={valores.secretaria ?? ""} key={valores.secretaria ?? ""} className={CLASE_CONTROL}>
          <option value="">Todas</option>
          {secretarias.map((s) => (
            <option key={s} value={s}>
              {nombrePropio(s)}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Repartición" id="f-reparticion" ancho>
        <select
          id="f-reparticion"
          name="reparticion"
          defaultValue={valores.reparticion ? String(valores.reparticion) : ""}
          key={`${valores.secretaria}-${valores.reparticion}`}
          className={CLASE_CONTROL}
        >
          <option value="">Todas</option>
          {repsVisibles.map((r) => (
            <option key={r.codigo} value={r.codigo}>
              {nombrePropio(r.nombre)} ({r.codigo})
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Convenio" id="f-convenio">
        <select id="f-convenio" name="convenio" defaultValue={valores.grupo ?? ""} key={valores.grupo ?? ""} className={CLASE_CONTROL}>
          <option value="">Todos</option>
          {GRUPOS.map((g) => (
            <option key={g} value={g}>
              {nombrePropio(g)}
            </option>
          ))}
        </select>
      </Campo>
      <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1 lg:pb-0.5">
        <noscript>
          <button type="submit" className="min-h-11 rounded-control bg-primario px-4 text-sm font-semibold text-sobre-solido">
            Aplicar
          </button>
        </noscript>
        {hayFiltros ? (
          <button
            type="button"
            onClick={() => iniciar(() => router.push(conCorte && valores.corte !== cortes[0]?.fecha ? `${ruta}?corte=${valores.corte}` : ruta, { scroll: false }))}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-semibold text-primario hover:bg-superficie-azul"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Limpiar filtros
          </button>
        ) : null}
        <span aria-live="polite" className="text-texto-secundario">
          {pendiente ? (
            <span className="inline-flex items-center gap-1.5 text-sm">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Actualizando…
            </span>
          ) : null}
        </span>
      </div>
    </form>
  );
}

function Campo({ etiqueta, id, ancho = false, children }: { etiqueta: string; id: string; ancho?: boolean; children: React.ReactNode }) {
  return (
    <div className={`min-w-0 ${ancho ? "lg:flex-[1.4]" : "lg:flex-1"}`}>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-texto-secundario">
        {etiqueta}
      </label>
      {children}
    </div>
  );
}
