import Image from "next/image";
import Link from "next/link";
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

// Componentes base con el lenguaje visual de DimTest/Applaza (D-002).

/** Ancho de página y márgenes laterales. */
export const CONTENEDOR = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-10";

type TipoAviso = "exito" | "advertencia" | "error" | "info";
const ESTILO_AVISO: Record<TipoAviso, { clase: string; icono: LucideIcon }> = {
  exito: { clase: "border-exito-borde bg-exito-fondo text-exito", icono: CircleCheck },
  advertencia: { clase: "border-advertencia-borde bg-advertencia-fondo text-advertencia", icono: TriangleAlert },
  error: { clase: "border-error-borde bg-error-fondo text-error", icono: CircleAlert },
  info: { clase: "border-info-borde bg-info-fondo text-info", icono: Info },
};

export function Aviso({ tipo = "info", titulo, children, accion }: { tipo?: TipoAviso; titulo?: ReactNode; children?: ReactNode; accion?: ReactNode }) {
  const { clase, icono: Icono } = ESTILO_AVISO[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`flex gap-3 rounded-tarjeta border px-4 py-3 text-sm ${clase}`}>
      <Icono aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        {titulo ? <p className="font-semibold">{titulo}</p> : null}
        {children ? <div className="text-texto">{children}</div> : null}
        {accion ? <div className="pt-1">{accion}</div> : null}
      </div>
    </div>
  );
}

export function EncabezadoPagina({ antetitulo, titulo, descripcion, acciones }: { antetitulo?: string; titulo: ReactNode; descripcion?: ReactNode; acciones?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-2">
        {antetitulo ? <p className="antetitulo text-primario">{antetitulo}</p> : null}
        <h1 className="text-[1.75rem] leading-tight font-bold text-institucional sm:text-[2rem]">{titulo}</h1>
        {descripcion ? <div className="max-w-3xl text-[15px] text-texto-secundario">{descripcion}</div> : null}
      </div>
      {acciones ? <div className="flex shrink-0 flex-wrap gap-2">{acciones}</div> : null}
    </header>
  );
}

/** Título de sección con la hoja amarilla delante. */
export function TituloSeccion({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={`flex items-center gap-2.5 text-[1.375rem] font-bold text-institucional ${className}`}>
      <span aria-hidden="true" className="hoja" />
      {children}
    </h2>
  );
}

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-tarjeta border border-borde bg-superficie shadow-tarjeta ${className}`}>{children}</section>;
}

/** Tarjeta con título y bajada para un gráfico o una tabla. */
export function Panel({ titulo, detalle, children, className = "", acciones }: { titulo: string; detalle?: ReactNode; children: ReactNode; className?: string; acciones?: ReactNode }) {
  return (
    <Tarjeta className={`flex min-w-0 flex-col p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[1.0625rem] font-bold text-institucional">{titulo}</h3>
          {detalle ? <p className="mt-0.5 text-[13px] text-texto-secundario">{detalle}</p> : null}
        </div>
        {acciones}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </Tarjeta>
  );
}

export function EstadoVacio({ icono: Icono, titulo, ayuda, accion }: { icono: LucideIcon; titulo: string; ayuda?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-tarjeta border border-dashed border-borde-control/50 bg-superficie px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-superficie-azul">
        <Icono aria-hidden="true" className="size-6 text-primario" />
      </span>
      <p className="font-display text-lg font-bold text-institucional">{titulo}</p>
      {ayuda ? <div className="max-w-md text-sm text-texto-secundario">{ayuda}</div> : null}
      {accion ? <div className="pt-2">{accion}</div> : null}
    </div>
  );
}

type TonoIndicador = "neutro" | "exito" | "advertencia" | "error" | "info";
const COLOR_TONO: Record<TonoIndicador, string> = {
  neutro: "bg-neutro-fondo text-texto-secundario",
  exito: "bg-exito-fondo text-exito-solido",
  advertencia: "bg-advertencia-fondo text-advertencia",
  error: "bg-error-fondo text-error",
  info: "bg-superficie-azul text-primario",
};

/** En el tema oscuro, el número toma el color de su ícono (salvo el neutro). */
const VALOR_TONO: Record<TonoIndicador, string> = {
  neutro: "",
  exito: "oscuro:text-exito",
  advertencia: "oscuro:text-advertencia",
  error: "oscuro:text-error",
  info: "oscuro:text-primario",
};

/** Indicador numérico: ícono en recuadro de color, etiqueta, valor y una línea de detalle. */
export function Indicador({
  titulo,
  valor,
  detalle,
  icono: Icono,
  tono = "info",
  href,
}: {
  titulo: string;
  valor: string;
  detalle?: ReactNode;
  icono: LucideIcon;
  tono?: TonoIndicador;
  href?: string;
}) {
  const contenido = (
    <>
      <span className={`grid size-[46px] shrink-0 place-items-center rounded-[14px] max-sm:size-10 ${COLOR_TONO[tono]}`}>
        <Icono aria-hidden="true" className="size-[21px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] text-texto-secundario">{titulo}</span>
        <strong className={`block font-display text-[24px] leading-tight font-bold text-institucional tabular-nums sm:text-[28px] ${VALOR_TONO[tono]}`}>{valor}</strong>
        {detalle ? <span className="block text-xs leading-snug text-texto-secundario">{detalle}</span> : null}
      </span>
    </>
  );
  const clase = "flex items-center gap-3 rounded-tarjeta border border-borde bg-superficie p-3.5 shadow-tarjeta sm:p-[18px]";
  return href ? (
    <Link href={href} className={`${clase} transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-azul-hover hover:shadow-elevada`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

/**
 * Marca combinada: isologo municipal + «Ciudad San Miguel de Tucumán» + nombre del sistema.
 * `apretada`: entre 1024 y 1279 px oculta «Ciudad San Miguel de Tucumán», para que entren las
 * secciones y el botón Salir en la barra.
 */
export function MarcaCiudad({ compacta = false, apretada = false }: { compacta?: boolean; apretada?: boolean }) {
  const ajuste = apretada ? " lg:hidden xl:block" : "";
  return (
    <span className="flex items-center gap-2.5 text-left text-institucional">
      <Image src="/marca/logo-smt-iso.png" alt="" width={235} height={235} className="size-9 shrink-0 sm:size-10" priority />
      <span className={compacta ? "sr-only" : `hidden leading-none min-[420px]:block${ajuste}`}>
        <small className="block text-[9px] font-bold tracking-[0.1em] uppercase">Ciudad</small>
        <b className="block max-w-[118px] font-display text-[15px] leading-[1.02] font-extrabold">San Miguel de Tucumán</b>
      </span>
      <i aria-hidden="true" className={compacta ? "hidden" : `mx-1.5 hidden h-9 w-[1.5px] shrink-0 bg-azul-suave min-[420px]:block${ajuste}`} />
      <span className="leading-none">
        <b className="block font-display text-[20px] font-extrabold tracking-tight text-primario">Capital Humano</b>
        <small className="mt-0.5 block text-[11px] whitespace-nowrap text-texto-secundario">Tablero de indicadores</small>
      </span>
    </span>
  );
}

export function PieInstitucional() {
  return (
    <footer className="border-t border-borde bg-superficie">
      <div className={`${CONTENEDOR} flex flex-col items-center justify-between gap-3 py-5 text-xs text-texto-secundario sm:flex-row`}>
        <p>Municipalidad de San Miguel de Tucumán · Dirección de Capital Humano</p>
        <p className="flex items-center gap-2">
          Desarrollado por la Dirección de Inteligencia Artificial
          <Image src="/marca/logo-dia.png" alt="" width={526} height={220} className="h-6 w-auto oscuro:brightness-[1.7]" />
        </p>
      </div>
    </footer>
  );
}

/** Clases de botón. */
export const CLASE_BOTON_PRIMARIO =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primario px-4 text-sm font-semibold text-sobre-solido transition-colors hover:bg-primario-oscuro disabled:cursor-not-allowed disabled:opacity-60";
export const CLASE_BOTON_SECUNDARIO =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-borde bg-superficie px-4 text-sm font-semibold text-institucional transition-colors hover:bg-superficie-azul hover:text-primario disabled:cursor-not-allowed disabled:opacity-60";
export const CLASE_CONTROL =
  "min-h-11 w-full rounded-control border border-borde-control/60 bg-superficie px-3 text-sm text-texto focus-visible:border-primario";
