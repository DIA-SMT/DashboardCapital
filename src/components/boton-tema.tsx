"use client";

import { Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CapturaPapel } from "@/lib/papel/superficie";
import type { Tema } from "@/lib/tema";

/*
 * El cambio de tema pasa la hoja como El San Miguelino: una foto de la página se enrolla sobre
 * un cilindro (WebGL) y deja ver el otro tema debajo. A oscuro, la hoja avanza; a claro, vuelve.
 * Sin WebGL, si la foto no llega a tiempo o con «menos movimiento», el tema cambia directo.
 */

const DURACION = 760;
const ESPERA_MAXIMA_CAPTURA = 900;
/** Una foto sirve si es de esta misma vista y es reciente. */
const VIGENCIA_CAPTURA = 4000;

type Motor = typeof import("@/lib/papel/captura") & typeof import("@/lib/papel/superficie");
let motor: Promise<Motor> | undefined;
const cargarMotor = () =>
  (motor ??= Promise.all([import("@/lib/papel/captura"), import("@/lib/papel/superficie")]).then(([captura, superficie]) => ({
    ...captura,
    ...superficie,
  })));

const quieto = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hoja = () => document.querySelector<HTMLElement>("[data-hoja]");
/** La barra de arriba: gira con la hoja, pero se fotografía aparte. */
const barra = () => document.querySelector<HTMLElement>("[data-hoja] > header");
const firma = () =>
  [location.pathname, location.search, scrollX, scrollY, innerWidth, innerHeight, document.documentElement.dataset.tema].join(":");

/** Cambia entre el tema claro y el oscuro (D-018) y lo recuerda en este navegador por un año. */
export function BotonTema({ tema: inicial, className = "" }: { tema: Tema; className?: string }) {
  const [tema, setTema] = useState<Tema>(inicial);
  const oscuro = tema === "oscuro";
  const foto = useRef<{ firma: string; en: number; captura: Promise<CapturaPapel | null> } | null>(null);
  const enCurso = useRef(false);
  const cuadro = useRef(0);

  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);

  // Con la página quieta, se baja el motor y se preparan las fuentes de la foto.
  useEffect(() => {
    if (quieto()) return;
    const preparar = () => {
      const elemento = hoja();
      if (elemento) void cargarMotor().then(({ prepararFuentes }) => document.fonts.ready.then(() => prepararFuentes(elemento)));
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(preparar, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(preparar, 1500);
    return () => clearTimeout(id);
  }, []);

  /** Saca la foto al acercarse al botón, para que el clic no tenga que esperarla. */
  const preparar = useCallback(() => {
    if (enCurso.current || quieto()) return null;
    const actual = firma();
    if (foto.current && foto.current.firma === actual && performance.now() - foto.current.en < VIGENCIA_CAPTURA) return foto.current.captura;
    const elemento = hoja();
    if (!elemento) return null;
    const captura = cargarMotor()
      .then(async ({ capturarPapel }) => {
        await document.fonts.ready;
        return capturarPapel(elemento, barra());
      })
      .catch(() => null);
    foto.current = { firma: actual, en: performance.now(), captura };
    return captura;
  }, []);

  async function cambiar() {
    if (enCurso.current) return;
    const nuevo: Tema = oscuro ? "claro" : "oscuro";
    const raiz = document.documentElement;
    const aplicar = () => {
      // Sin transiciones durante el cambio: si no, lo que tiene transición de color queda a mitad.
      raiz.setAttribute("data-cambiando-tema", "");
      raiz.dataset.tema = nuevo;
      void raiz.offsetHeight;
      requestAnimationFrame(() => raiz.removeAttribute("data-cambiando-tema"));
      const seguro = location.protocol === "https:" ? "; secure" : "";
      document.cookie = `tema=${nuevo}; path=/; max-age=31536000; samesite=lax${seguro}`;
      setTema(nuevo);
    };

    const pedido = preparar();
    if (!pedido) return aplicar();
    enCurso.current = true;
    raiz.dataset.papelOcupado = "true";
    const libre = () => {
      enCurso.current = false;
      delete raiz.dataset.papelOcupado;
    };
    const captura = await Promise.race([pedido, new Promise<null>((r) => setTimeout(() => r(null), ESPERA_MAXIMA_CAPTURA))]);
    foto.current = null;
    let superficie: ReturnType<Motor["crearSuperficie"]> = null;
    if (captura && hoja()) {
      try {
        superficie = (await cargarMotor()).crearSuperficie(captura, nuevo === "oscuro");
      } catch {
        superficie = null;
      }
    }
    if (!superficie) {
      aplicar();
      return libre();
    }
    const papel = superficie;
    // La foto ya tapa la página: el tema cambia debajo y recién ahí la hoja empieza a girar.
    cuadro.current = requestAnimationFrame(() => {
      aplicar();
      const inicio = performance.now();
      const animar = (ahora: number) => {
        const t = Math.min(1, (ahora - inicio) / DURACION);
        papel.dibujar(t * t * (3 - 2 * t));
        if (t < 1) cuadro.current = requestAnimationFrame(animar);
        else {
          papel.destruir();
          libre();
        }
      };
      cuadro.current = requestAnimationFrame(animar);
    });
  }

  return (
    <button
      type="button"
      onClick={cambiar}
      onPointerEnter={preparar}
      onPointerDown={preparar}
      onFocus={preparar}
      aria-pressed={oscuro}
      aria-label="Tema oscuro"
      title={oscuro ? "Pasar al tema claro" : "Pasar al tema oscuro"}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[14px] border border-borde bg-superficie text-institucional transition-colors hover:bg-superficie-azul hover:text-primario ${className}`}
    >
      {oscuro ? <Sun aria-hidden="true" className="size-[19px]" /> : <Moon aria-hidden="true" className="size-[19px]" />}
    </button>
  );
}
