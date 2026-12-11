"use client";

import Link from "next/link";
import { BotonTema } from "@/components/boton-tema";
import type { Tema } from "@/lib/tema";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRightLeft,
  Building2,
  ChartLine,
  ChevronDown,
  CircleUserRound,
  ClipboardCheck,
  Database,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRoundSearch,
  UserRoundCog,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { MarcaCiudad } from "@/components/ui";
import { salirAccion } from "@/features/acceso/actions";

interface Item {
  href: string;
  texto: string;
  icono: LucideIcon;
}

/** Las secciones de la nómina (los cortes de Civitas): comparten filtros y van como pestañas debajo de la barra. */
const NOMINA: Item[] = [
  { href: "/", texto: "Resumen", icono: LayoutDashboard },
  { href: "/dotacion", texto: "Dotación", icono: UsersRound },
  { href: "/estructura", texto: "Estructura", icono: Building2 },
  { href: "/perfil", texto: "Perfil", icono: UserRoundSearch },
  { href: "/evolucion", texto: "Evolución", icono: ChartLine },
];

/** Las secciones que salen de las planillas sincronizadas (D-007, D-015), los informes de Migue (D-017) y Datos. */
const OTRAS: Item[] = [
  { href: "/movimientos", texto: "Movimientos", icono: ArrowRightLeft },
  { href: "/auditorias", texto: "Auditorías", icono: ClipboardCheck },
  { href: "/informes", texto: "Informes", icono: FileText },
  { href: "/datos", texto: "Datos", icono: Database },
];

/** Los filtros viajan entre las secciones de la nómina (no al resto). */
const DE_NOMINA = new Set(NOMINA.map((i) => i.href));

/**
 * Barra superior: marca a la izquierda y secciones al centro (subrayado azul en la activa). En las
 * secciones de la nómina, una fila de pestañas debajo. Debajo de 1024 px las secciones pasan a un
 * menú que entra desde la derecha.
 */
/**
 * Menú de la cuenta en la barra (desde 1024 px): cambiar la contraseña, Usuarios para quien
 * administra (D-014) y Salir. Se cierra con Escape, al hacer clic afuera o al elegir algo.
 */
function MenuCuenta({ nombre, administra }: { nombre: string; administra: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  const opcion =
    "flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] font-semibold text-institucional hover:bg-superficie-azul hover:text-primario";
  return (
    <div ref={caja} className="relative hidden shrink-0 lg:block">
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-controls="menu-cuenta"
        className="inline-flex h-11 max-w-44 items-center gap-2 rounded-[14px] border border-borde bg-superficie px-3 text-[14px] font-semibold text-institucional hover:bg-superficie-azul hover:text-primario"
      >
        <CircleUserRound aria-hidden="true" className="size-[18px] shrink-0" />
        <span className="truncate">{nombre.split(" ")[0]}</span>
        <span className="sr-only">: menú de tu cuenta</span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${abierto ? "rotate-180" : ""}`} />
      </button>
      <div
        id="menu-cuenta"
        hidden={!abierto}
        className="absolute top-[calc(100%+8px)] right-0 z-50 w-64 rounded-2xl border border-borde bg-superficie p-2 shadow-[0_16px_45px_rgb(9_35_76/0.16)]"
      >
        <p className="truncate px-3 pt-1.5 pb-2 text-sm text-texto-secundario">Ingresaste como {nombre}</p>
        <Link href="/cambiar-clave" onClick={() => setAbierto(false)} className={opcion}>
          <KeyRound aria-hidden="true" className="size-4 text-icono" />
          Cambiar mi contraseña
        </Link>
        {administra ? (
          <Link href="/usuarios" onClick={() => setAbierto(false)} className={opcion}>
            <UserRoundCog aria-hidden="true" className="size-4 text-icono" />
            Usuarios
          </Link>
        ) : null}
        <form action={salirAccion} className="mt-1 border-t border-borde pt-1">
          <button type="submit" className={opcion}>
            <LogOut aria-hidden="true" className="size-4 text-icono" />
            Salir
          </button>
        </form>
      </div>
    </div>
  );
}

export function Navegacion({ nombre, administra, tema }: { nombre: string; administra: boolean; tema: Tema }) {
  const ruta = usePathname();
  const params = useSearchParams();
  const [abierto, setAbierto] = useState(false);
  const botonMenu = useRef<HTMLButtonElement>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const enNomina = DE_NOMINA.has(ruta);
  const activo = (href: string) => (href === "/" ? ruta === "/" : ruta.startsWith(href));
  const destino = (href: string) => {
    const q = params.toString();
    return DE_NOMINA.has(href) && enNomina && q ? `${href}?${q}` : href;
  };
  const principales: (Item & { actual: boolean })[] = [
    { href: "/", texto: "Nómina", icono: UsersRound, actual: enNomina },
    ...OTRAS.map((i) => ({ ...i, actual: activo(i.href) })),
  ];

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

  const enlaceMenu = (i: Item, sangria = false) => (
    <li key={i.href}>
      <Link
        href={destino(i.href)}
        onClick={() => setAbierto(false)}
        aria-current={activo(i.href) ? "page" : undefined}
        className={`relative flex items-center gap-3 border-b border-borde px-1 font-display font-bold hover:text-primario ${
          sangria ? "min-h-12 pl-4 text-[15.5px]" : "min-h-14 text-[16.5px]"
        } ${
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
  );

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-borde bg-superficie shadow-[0_1px_0_rgb(9_35_76/0.03)]">
        <div className="flex h-[72px] items-center gap-2 px-4 sm:gap-4 sm:px-6 2xl:px-10">
          <Link href="/" aria-label="Tablero de Capital Humano, ir al resumen" className="-ml-1 shrink-0 rounded-xl p-1">
            <MarcaCiudad apretada />
          </Link>

          <nav aria-label="Secciones del tablero" className="hidden min-w-0 flex-1 justify-center lg:flex">
            <ul className="flex gap-0.5 xl:gap-1">
              {principales.map((i) => (
                <li key={i.href}>
                  <Link
                    href={destino(i.href)}
                    // En una pestaña de la nómina, «Nómina» marca la sección; la página la marcan las pestañas.
                    aria-current={i.actual ? (i.href === "/" ? "true" : "page") : undefined}
                    className={`relative flex h-[46px] items-center rounded-full px-2.5 text-[14.5px] font-semibold whitespace-nowrap transition-colors hover:bg-superficie-azul hover:text-primario xl:px-3 ${
                      i.actual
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
          <BotonTema tema={tema} className="ml-auto lg:ml-0" />
          <MenuCuenta nombre={nombre} administra={administra} />

          <button
            ref={botonMenu}
            type="button"
            onClick={() => setAbierto(true)}
            aria-expanded={abierto}
            aria-controls="menu-tablero"
            className="inline-flex h-11 items-center gap-2 rounded-[14px] border border-borde bg-superficie px-3.5 text-[15px] sm:px-4 font-bold text-institucional hover:bg-superficie-azul lg:hidden"
          >
            <Menu aria-hidden="true" className="size-[19px]" />
            Menú
          </button>
        </div>

        {enNomina ? (
          <nav aria-label="Secciones de la nómina" className="border-t border-borde">
            <ul className="mx-auto flex w-full max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-10">
              {NOMINA.map((i) => (
                <li key={i.href} className="shrink-0">
                  <Link
                    href={destino(i.href)}
                    aria-current={activo(i.href) ? "page" : undefined}
                    className={`relative flex h-11 items-center gap-1.5 px-2.5 text-[14px] font-semibold whitespace-nowrap transition-colors hover:text-primario ${
                      activo(i.href)
                        ? "text-primario after:absolute after:inset-x-2.5 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-primario"
                        : "text-texto-secundario"
                    }`}
                  >
                    <i.icono aria-hidden="true" className="size-4" />
                    {i.texto}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <div
        aria-hidden="true"
        onClick={cerrar}
        className={`fixed inset-0 z-50 bg-banda/45 transition-opacity lg:hidden ${abierto ? "opacity-100" : "pointer-events-none opacity-0"}`}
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
          <p id="menu-nomina" className="antetitulo pt-2 pb-1 text-primario">
            Nómina
          </p>
          <ul aria-labelledby="menu-nomina">{NOMINA.map((i) => enlaceMenu(i, true))}</ul>
          <p id="menu-gestion" className="antetitulo pt-5 pb-1 text-primario">
            Gestión de personal
          </p>
          <ul aria-labelledby="menu-gestion">{OTRAS.map((i) => enlaceMenu(i))}</ul>
        </nav>
        <form action={salirAccion} className="mt-auto border-t border-borde pt-4">
          <p className="mb-2 truncate text-sm text-texto-secundario">Ingresaste como {nombre}</p>
          <ul className="mb-3">
            {enlaceMenu({ href: "/cambiar-clave", texto: "Cambiar mi contraseña", icono: KeyRound })}
            {administra ? enlaceMenu({ href: "/usuarios", texto: "Usuarios", icono: UserRoundCog }) : null}
          </ul>
          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-borde bg-superficie px-4 text-[15px] font-bold text-institucional hover:bg-superficie-azul hover:text-primario"
          >
            <LogOut aria-hidden="true" className="size-[18px]" />
            Salir
          </button>
        </form>
      </aside>
    </>
  );
}
