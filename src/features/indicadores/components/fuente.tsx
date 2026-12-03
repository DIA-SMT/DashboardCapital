import Link from "next/link";
import { CloudOff, FlaskConical, TriangleAlert } from "lucide-react";
import { CLASE_BOTON_PRIMARIO, CONTENEDOR, EncabezadoPagina, EstadoVacio } from "@/components/ui";
import { FUENTES, type FuenteId } from "@/domain/fuentes";
import { fechaHora } from "@/lib/fechas";

export interface EstadoLectura {
  id: FuenteId;
  configurada: boolean;
  sincronizada_at: Date | null;
  estado: string | null;
  /** Si lee las planillas inventadas de desarrollo. */
  ejemplo: boolean;
}

const nombre = (id: FuenteId) => FUENTES.find((f) => f.id === id)?.nombre ?? id;

/** De dónde salen los datos de la página y cuándo se leyeron, debajo del título. */
export function Procedencia({ fuentes }: { fuentes: EstadoLectura[] }) {
  const leidas = fuentes.filter((f) => f.sincronizada_at);
  if (!leidas.length) return null;
  const conError = fuentes.filter((f) => f.estado === "error");
  const deEjemplo = fuentes.some((f) => f.ejemplo);
  return (
    <span className="mt-1 block text-[13px]">
      {deEjemplo ? (
        <strong className="mr-2 inline-flex items-center gap-1 rounded-full bg-advertencia-fondo px-2 py-0.5 text-xs font-semibold text-advertencia">
          <FlaskConical aria-hidden="true" className="size-3.5" />
          Datos inventados de ejemplo
        </strong>
      ) : null}
      {leidas.map((f, i) => (
        <span key={f.id}>
          {i ? " · " : ""}
          {nombre(f.id)}: leída el <strong className="font-semibold text-institucional">{fechaHora(f.sincronizada_at!)}</strong>
        </span>
      ))}
      {conError.length ? (
        <Link href="/datos#titulo-fuentes" className="ml-2 inline-flex items-center gap-1 font-semibold text-advertencia underline-offset-4 hover:underline">
          <TriangleAlert aria-hidden="true" className="size-3.5" />
          La última lectura de {conError.map((f) => nombre(f.id)).join(" y ")} falló
        </Link>
      ) : null}
    </span>
  );
}

/** La página entera cuando ninguna de sus fuentes tiene datos todavía. */
export function SinFuente({ antetitulo, titulo, fuentes }: { antetitulo: string; titulo: string; fuentes: FuenteId[] }) {
  const nombres = fuentes.map(nombre);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : nombres[0];
  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <EncabezadoPagina antetitulo={antetitulo} titulo={titulo} />
      <EstadoVacio
        icono={CloudOff}
        titulo="Todavía no hay datos de esta sección"
        ayuda={`Sale de las planillas de ${lista}. Pegá sus links en Datos → Fuentes automáticas y el tablero las lee solo.`}
        accion={
          <Link href="/datos#titulo-fuentes" className={CLASE_BOTON_PRIMARIO}>
            Configurar fuentes
          </Link>
        }
      />
    </div>
  );
}
