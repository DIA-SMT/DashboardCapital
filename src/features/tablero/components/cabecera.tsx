import Link from "next/link";
import { Database } from "lucide-react";
import { CLASE_BOTON_PRIMARIO, CONTENEDOR, EncabezadoPagina, EstadoVacio } from "@/components/ui";
import { nombrePropio } from "@/domain/nombres";
import { fecha as formatoFecha } from "@/lib/fechas";
import type { Opciones } from "../consultas";
import type { Corte, Filtro } from "../filtros";
import { BarraFiltros } from "./barra-filtros";

/** Encabezado de cada sección: título, fecha del corte y filtros. */
export function CabeceraTablero({
  antetitulo,
  titulo,
  descripcion,
  filtro,
  cortes,
  opciones,
  conCorte = true,
}: {
  antetitulo: string;
  titulo: string;
  descripcion?: React.ReactNode;
  filtro: Filtro;
  cortes: Corte[];
  opciones: Opciones;
  conCorte?: boolean;
}) {
  const nombreReparticion = opciones.reparticiones.find((r) => r.codigo === filtro.reparticion)?.nombre;
  const partes = [
    filtro.secretaria && nombrePropio(filtro.secretaria),
    nombreReparticion && nombrePropio(nombreReparticion),
    filtro.grupo && nombrePropio(filtro.grupo),
  ].filter(Boolean);
  return (
    <div className="space-y-5">
      <EncabezadoPagina
        antetitulo={antetitulo}
        titulo={titulo}
        descripcion={
          <>
            {descripcion}
            {conCorte ? (
              <span className="mt-1 block">
                Datos del corte del <strong className="text-institucional">{formatoFecha(filtro.fecha)}</strong>
                {filtro.corteId === cortes[0]?.id ? " (el último cargado)" : ""}
                {partes.length ? <> · {partes.join(" · ")}</> : null}.
              </span>
            ) : null}
          </>
        }
      />
      <BarraFiltros
        cortes={cortes}
        secretarias={opciones.secretarias}
        reparticiones={opciones.reparticiones}
        valores={{ corte: filtro.fecha, secretaria: filtro.secretaria, reparticion: filtro.reparticion, grupo: filtro.grupo }}
        conCorte={conCorte}
      />
    </div>
  );
}

/** Lo que se ve antes de cargar el primer corte. */
export function SinCortes() {
  return (
    <div className={`${CONTENEDOR} py-10`}>
      <EstadoVacio
        icono={Database}
        titulo="Todavía no hay datos cargados"
        ayuda="Subí el export de la nómina de Civitas (o la planilla vieja) en la sección Datos y el tablero se arma solo."
        accion={
          <Link href="/datos" className={CLASE_BOTON_PRIMARIO}>
            Ir a Datos
          </Link>
        }
      />
    </div>
  );
}
