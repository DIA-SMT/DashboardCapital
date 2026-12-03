"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Building2, ChartLine, Database, LayoutDashboard, Menu, UsersRound, UserRoundSearch, X, type LucideIcon } from "lucide-react";
import { MarcaCiudad } from "@/components/ui";

interface Item {
  href: string;
  texto: string;
  icono: LucideIcon;
}

const ITEMS: Item[] = [
  { href: "/", texto: "Resumen", icono: LayoutDashboard },
  { href: "/dotacion", texto: "Dotación", icono: UsersRound },
  { href: "/estructura", texto: "Estructura", icono: Building2 },
  { href: "/perfil", texto: "Perfil", icono: UserRoundSearch },
  { href: "/evolucion", texto: "Evolución", icono: ChartLine },
  { href: "/datos", texto: "Datos", icono: Database },
];

/** Los filtros viajan entre secciones del tablero (no a Datos). */
const CON_FILTROS = new Set(["/", "/dotacion", "/estructura", "/perfil", "/evolucion"]);

/**
 * Barra superior: marca a la izquierda y secciones al centro (subrayado azul en la activa).
 * Debajo de 1024 px las secciones pasan a un menú que entra desde la derecha.
 */
export function Navegacion() {
  const ruta = usePathname();
  const params = useSearchParams();
  const [abierto, setAbierto] = useState(false);
  const botonMenu = useRef<HTMLButtonElement>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const activo = (href: string) => (href === "/" ? ruta === "/" : ruta.startsWith(href));
  const destino = (href: string) => {
    const q = params.toString();
    return CON_FILTROS.has(href) && CON_FILTROS.has(ruta) && q ? `${href}?${q}` : href;
  };

  useEffect(() => {
    if (!abierto) return;
    botonCerrar.current?.focus();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  function cerrar() {
    setAbierto(false);
    botonMenu.current?.focus();
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-borde bg-superficie shadow-[0_1px_0_rgb(9_35_76/0.03)]">
        <div className="flex h-[72px] items-center gap-4 px-4 sm:px-6 2xl:px-10">
          <Link href="/" aria-label="Tablero de Capital Humano, ir al resumen" className="-ml-1 shrink-0 rounded-xl p-1">
            <MarcaCiudad />
          </Link>

          <nav aria-label="Secciones del tablero" className="hidden min-w-0 flex-1 justify-center lg:flex">
            <ul className="flex gap-1">
              {ITEMS.map((i) => (
                <li key={i.href}>
                  <Link
                    href={destino(i.href)}
                    aria-current={activo(i.href) ? "page" : undefined}
                    className={`relative flex h-[46px] items-center rounded-full px-3 text-[14.5px] font-semibold whitespace-nowrap transition-colors hover:bg-superficie-azul hover:text-primario ${
                      activo(i.href)
                        ? "text-primario after:absolute after:inset-x-3 after:bottom-[3px] after:h-[3px] after:rounded-full after:bg-primario"
                        : "text-institucional"
                    }`}
                  >
                    {i.texto}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <span className="hidden w-[180px] shrink-0 xl:block" aria-hidden="true" />

          <button
            ref={botonMenu}
            type="button"
            onClick={() => setAbierto(true)}
            aria-expanded={abierto}
            aria-controls="menu-tablero"
            className="ml-auto inline-flex h-11 items-center gap-2 rounded-[14px] border border-borde bg-superficie px-4 text-[15px] font-bold text-institucional hover:bg-superficie-azul lg:hidden"
          >
            <Menu aria-hidden="true" className="size-[19px]" />
            Menú
          </button>
        </div>
      </header>

      <div
        aria-hidden="true"
        onClick={cerrar}
        className={`fixed inset-0 z-50 bg-institucional/45 transition-opacity lg:hidden ${abierto ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        id="menu-tablero"
        role="dialog"
        aria-modal="true"
        aria-label="Menú del tablero"
        inert={!abierto}
        className={`fixed inset-y-0 right-0 z-50 flex w-[min(340px,88vw)] flex-col overflow-y-auto rounded-l-3xl bg-superficie px-5 pt-5 pb-4 shadow-[-16px_0_45px_rgb(9_35_76/0.22)] transition-transform duration-200 ease-salida lg:hidden ${
          abierto ? "translate-x-0" : "translate-x-[105%]"
        }`}
      >
        <div className="flex items-center justify-between gap-2.5 pb-2.5">
          <MarcaCiudad compacta />
          <button
            ref={botonCerrar}
            type="button"
            onClick={cerrar}
            aria-label="Cerrar menú"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-borde text-institucional hover:bg-superficie-azul hover:text-primario"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <nav aria-label="Secciones del tablero" className="mt-2">
          <ul>
            {ITEMS.map((i) => (
              <li key={i.href}>
                <Link
                  href={destino(i.href)}
                  onClick={() => setAbierto(false)}
                  aria-current={activo(i.href) ? "page" : undefined}
                  className={`relative flex min-h-14 items-center gap-3 border-b border-borde px-1 font-display text-[16.5px] font-bold hover:text-primario ${
                    activo(i.href)
                      ? "text-primario before:absolute before:top-3.5 before:bottom-3.5 before:-left-5 before:w-1 before:rounded-r before:bg-amarillo"
                      : "text-institucional"
                  }`}
                >
                  <i.icono aria-hidden="true" className={`size-5 shrink-0 ${activo(i.href) ? "text-primario" : "text-icono"}`} />
                  <span className="flex-1">{i.texto}</span>
                  <span aria-hidden="true" className="mr-1.5 size-2 rotate-45 border-t-2 border-r-2 border-primario" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}
