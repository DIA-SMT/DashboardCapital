"use client";

import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import type { Tema } from "@/lib/tema";

/** Cambia entre el tema claro y el oscuro (D-018) y lo recuerda en este navegador por un año. */
export function BotonTema({ tema: inicial, className = "" }: { tema: Tema; className?: string }) {
  const [tema, setTema] = useState<Tema>(inicial);
  const oscuro = tema === "oscuro";
  function cambiar() {
    const nuevo: Tema = oscuro ? "claro" : "oscuro";
    setTema(nuevo);
    document.documentElement.dataset.tema = nuevo;
    const seguro = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `tema=${nuevo}; path=/; max-age=31536000; samesite=lax${seguro}`;
  }
  return (
    <button
      type="button"
      onClick={cambiar}
      aria-pressed={oscuro}
      aria-label="Tema oscuro"
      title={oscuro ? "Pasar al tema claro" : "Pasar al tema oscuro"}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[14px] border border-borde bg-superficie text-institucional transition-colors hover:bg-superficie-azul hover:text-primario ${className}`}
    >
      {oscuro ? <Sun aria-hidden="true" className="size-[19px]" /> : <Moon aria-hidden="true" className="size-[19px]" />}
    </button>
  );
}
