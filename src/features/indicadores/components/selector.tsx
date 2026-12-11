"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { CLASE_CONTROL } from "@/components/ui";

export interface CampoFiltro {
  nombre: string;
  etiqueta: string;
  valor: string;
  opciones: { valor: string; texto: string }[];
}

/**
 * Filtros simples de una página (período, proceso…), en una fila arriba de los gráficos. Cada
 * cambio actualiza la URL. Sin JavaScript, funciona con el botón «Aplicar».
 */
export function FiltrosPagina({ campos, etiqueta }: { campos: CampoFiltro[]; etiqueta: string }) {
  const router = useRouter();
  const ruta = usePathname();
  const [pendiente, iniciar] = useTransition();

  function aplicar(form: HTMLFormElement) {
    const u = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v) u.set(k, v);
    const q = u.toString();
    iniciar(() => router.push(q ? `${ruta}?${q}` : ruta, { scroll: false }));
  }

  return (
    <form
      method="get"
      action={ruta}
      aria-label={etiqueta}
      onChange={(e) => aplicar(e.currentTarget)}
      onSubmit={(e) => {
        e.preventDefault();
        aplicar(e.currentTarget);
      }}
      className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-3 shadow-tarjeta sm:flex-row sm:items-end"
    >
      {campos.map((c) => (
        <div key={c.nombre} className="min-w-0 sm:w-80">
          <label htmlFor={`f-${c.nombre}`} className="mb-1 block text-xs font-semibold text-texto-secundario">
            {c.etiqueta}
          </label>
          <select id={`f-${c.nombre}`} name={c.nombre} defaultValue={c.valor} key={c.valor} className={CLASE_CONTROL}>
            {c.opciones.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.texto}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="flex items-center gap-2 sm:pb-0.5">
        <noscript>
          <button type="submit" className="min-h-11 rounded-control bg-primario px-4 text-sm font-semibold text-sobre-solido">
            Aplicar
          </button>
        </noscript>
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
