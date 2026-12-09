import type { Metadata } from "next";
import { colorSerie, Lineas, Tabla, type Serie } from "@/components/graficos";
import { Aviso, CONTENEDOR, Panel } from "@/components/ui";
import { GRUPOS, type Punto } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { CabeceraTablero, SinCortes } from "@/features/tablero/components/cabecera";
import { evolucion, movimientosPorCorte, opcionesDeFiltro } from "@/features/tablero/consultas";
import { resolverFiltro, type Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { fecha as formatoFecha } from "@/lib/fechas";
import { conSigno, numero } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Evolución" };

/** Secretarías que se dibujan por separado; el resto va junto en «Otras» (la paleta no da para 14 líneas). */
const SECRETARIAS_VISIBLES = 5;

function seriesPor(puntos: Punto[], categorias: string[], color: (i: number) => string, nombre = (s: string) => s): Serie[] {
  return categorias.map((c, i) => ({
    nombre: nombre(c),
    color: color(i),
    puntos: puntos.filter((p) => p.categoria === c),
  }));
}

export default async function PaginaEvolucion({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const r = await resolverFiltro(q, p);
    if (!r) return null;
    const f = r.filtro;
    const [porGrupo, porSecretaria, movimientos, opciones] = await Promise.all([
      evolucion(q, f, "grupo"),
      evolucion(q, f, "secretaria"),
      movimientosPorCorte(q, f),
      opcionesDeFiltro(q, f.corteId),
    ]);
    return { ...r, porGrupo, porSecretaria, movimientos, opciones };
  });
  if (!datos) return <SinCortes />;
  const { filtro, cortes, porGrupo, porSecretaria, movimientos, opciones } = datos;

  const grupos = GRUPOS.filter((g) => porGrupo.puntos.some((p) => p.categoria === g && p.cantidad > 0));
  // Color fijo por grupo: el mismo índice que en el resto del tablero.
  const seriesGrupo = seriesPor(porGrupo.puntos, grupos, (i) => colorSerie(GRUPOS.indexOf(grupos[i]) + 1), nombrePropio);

  // Secretarías: las más grandes en la última fecha, en ese orden; el resto se suma en «Otras».
  const ultima = porSecretaria.puntos.at(-1)?.fecha;
  const ranking = porSecretaria.puntos
    .filter((x) => x.fecha === ultima)
    .sort((a, b) => b.cantidad - a.cantidad)
    .map((x) => x.categoria);
  const visibles = ranking.slice(0, SECRETARIAS_VISIBLES);
  const otras = new Map<string, number>();
  for (const x of porSecretaria.puntos) if (!visibles.includes(x.categoria)) otras.set(x.fecha, (otras.get(x.fecha) ?? 0) + x.cantidad);
  const seriesSecretaria = [
    ...seriesPor(porSecretaria.puntos, visibles, (i) => colorSerie(i + 1), nombrePropio),
    ...(otras.size ? [{ nombre: "Otras secretarías", color: colorSerie(0), puntos: [...otras].map(([fecha, cantidad]) => ({ fecha, cantidad })) }] : []),
  ];
  const conMovimientos = movimientos.filter((m) => m.altas || m.bajas);

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <CabeceraTablero
        antetitulo="Evolución"
        titulo="Cómo cambió la dotación"
        descripcion="Cantidad de agentes en cada corte cargado. Sin filtros se suman los registros anteriores de la planilla de Capital Humano."
        filtro={filtro}
        cortes={cortes}
        opciones={opciones}
        conCorte={false}
      />

      {!porGrupo.conHistorico ? (
        <Aviso tipo="info" titulo="Con filtros se ven solo los cortes cargados">
          Los registros anteriores de la planilla tienen totales por convenio y por secretaría, sin el detalle de cada agente: no se pueden filtrar.
        </Aviso>
      ) : null}

      <Panel titulo="Total de agentes" detalle="Dotación en cada fecha">
        <Lineas titulo="Total de agentes por fecha" series={[{ nombre: "Agentes", color: colorSerie(1), puntos: porGrupo.total }]} desdeCero={false} />
      </Panel>

      <Panel titulo="Por convenio" detalle="Agentes de cada grupo de convenio en cada fecha">
        <Lineas titulo="Agentes por convenio y por fecha" series={seriesGrupo} />
      </Panel>

      <Panel
        titulo="Por secretaría"
        detalle={`Las ${Math.min(SECRETARIAS_VISIBLES, visibles.length)} secretarías con más agentes${otras.size ? ", y el resto sumado" : ""}`}
      >
        <Lineas titulo="Agentes por secretaría y por fecha" series={seriesSecretaria} />
      </Panel>

      <Panel titulo="Altas y bajas entre cortes" detalle="Legajos que entran o salen de la dotación respecto del corte anterior. Los pases entre reparticiones no cuentan.">
        {conMovimientos.length ? (
          <Tabla
            columnas={[{ titulo: "Corte" }, { titulo: "Altas", derecha: true }, { titulo: "Bajas", derecha: true }, { titulo: "Diferencia", derecha: true }]}
            filas={[...movimientos].reverse().map((m) => [formatoFecha(m.fecha), numero(m.altas), numero(m.bajas), conSigno(m.altas - m.bajas)])}
            pie={[
              "Total",
              numero(movimientos.reduce((s, m) => s + m.altas, 0)),
              numero(movimientos.reduce((s, m) => s + m.bajas, 0)),
              conSigno(movimientos.reduce((s, m) => s + m.altas - m.bajas, 0)),
            ]}
          />
        ) : (
          <p className="text-sm text-texto-secundario">Hacen falta al menos dos cortes para comparar.</p>
        )}
      </Panel>
    </div>
  );
}
