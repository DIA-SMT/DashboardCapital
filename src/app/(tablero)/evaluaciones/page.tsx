import type { Metadata } from "next";
import { Award, ClipboardList, RefreshCw, UserCheck } from "lucide-react";
import { colorSerie, Columnas, Lineas, Tabla } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, Indicador, Panel, TituloSeccion } from "@/components/ui";
import { nombrePropio } from "@/domain/nombres";
import { Procedencia, SinFuente } from "@/features/indicadores/components/fuente";
import { FiltrosPagina } from "@/features/indicadores/components/selector";
import { evaluaciones, lecturas, periodosEvaluacion } from "@/features/indicadores/consultas";
import type { Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { decimal, numero, porcentaje, SIN_DATO } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Evaluaciones" };

/** Las notas de la planilla, de menor a mayor. Las que no estén acá van al final. */
const ORDEN_NOTAS = ["BASICO", "INTERMEDIO", "AVANZADO", "EXPERTO"];
const conPorcentaje = (n: number) => `${decimal(n)} %`;
const promedio = (n: number | null) => (n === null ? "—" : decimal(n));

export default async function PaginaEvaluaciones({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const pedido = Array.isArray(p.periodo) ? p.periodo[0] : p.periodo;
  const datos = await conBase(async (q) => {
    const fuentes = await lecturas(q, ["evaluaciones"]);
    const periodos = await periodosEvaluacion(q);
    if (!periodos.length) return null;
    // Un período que no existe se ignora: se muestra el último.
    const actual = periodos.find((x) => x.periodo === pedido) ?? periodos[periodos.length - 1];
    return { fuentes, periodos, actual, e: await evaluaciones(q, actual.periodo) };
  });
  if (!datos) return <SinFuente antetitulo="Evaluaciones" titulo="Evaluaciones de desempeño" fuentes={["evaluaciones"]} />;
  const { fuentes, periodos, actual, e } = datos;
  const ultimo = periodos[periodos.length - 1];
  const nombre = (s: string) => (s === SIN_DATO ? "Sin dato" : nombrePropio(s));
  const notas = [...e.notas].sort((a, b) => {
    const [ia, ib] = [ORDEN_NOTAS.indexOf(a.etiqueta), ORDEN_NOTAS.indexOf(b.etiqueta)];
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const decididos = actual.recontratados + actual.no_recontratados;
  const conMes = periodos.filter((x) => x.mes && x.promedio !== null);

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <div className="space-y-5">
        <EncabezadoPagina
          antetitulo="Evaluaciones"
          titulo="Evaluaciones de desempeño"
          descripcion={
            <>
              Evaluaciones de los agentes contratados en cada período y si fueron recontratados.
              <Procedencia fuentes={fuentes} />
            </>
          }
        />
        <FiltrosPagina
          etiqueta="Período de evaluación"
          campos={[
            {
              nombre: "periodo",
              etiqueta: "Período de evaluación",
              valor: actual.periodo === ultimo.periodo ? "" : actual.periodo,
              opciones: [...periodos].reverse().map((x) => ({ valor: x.periodo === ultimo.periodo ? "" : x.periodo, texto: x.periodo === ultimo.periodo ? `${x.periodo} (último)` : x.periodo })),
            },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador titulo="Agentes en la planilla" valor={numero(actual.total)} icono={ClipboardList} tono="neutro" detalle={`Período ${actual.periodo}`} />
        <Indicador titulo="Evaluados" valor={numero(actual.evaluados)} icono={UserCheck} detalle={conPorcentaje(porcentaje(actual.evaluados, actual.total)) + " del total"} />
        <Indicador titulo="Puntaje promedio" valor={promedio(actual.promedio)} icono={Award} tono="neutro" detalle="Entre los evaluados" />
        <Indicador
          titulo="Recontratados"
          valor={numero(actual.recontratados)}
          icono={RefreshCw}
          tono="exito"
          detalle={decididos ? `${conPorcentaje(porcentaje(actual.recontratados, decididos))} de ${numero(decididos)} con decisión` : "Sin dato de recontratación"}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel titulo="Nota" detalle={`Período ${actual.periodo}`}>
          <Columnas datos={notas.map((n) => ({ ...n, etiqueta: nombre(n.etiqueta) }))} total={actual.evaluados} etiquetaEje="Nota de la evaluación" />
        </Panel>
        <Panel titulo="Competencias" detalle="Promedio de cada competencia evaluada">
          {e.competencias.length ? (
            <Tabla
              columnas={[{ titulo: "Competencia" }, { titulo: "Promedio", derecha: true }, { titulo: "Evaluados", derecha: true }]}
              filas={e.competencias.map((c) => [nombrePropio(c.competencia), decimal(c.promedio), numero(c.evaluados)])}
            />
          ) : (
            <p className="text-sm text-texto-secundario">Este período no tiene el detalle por competencia.</p>
          )}
        </Panel>
      </div>

      {e.faltas.con_datos ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Indicador titulo="Faltas con aviso" valor={numero(e.faltas.con_aviso ?? 0)} icono={ClipboardList} tono="neutro" detalle="Suma de los evaluados" />
          <Indicador titulo="Faltas sin aviso" valor={numero(e.faltas.sin_aviso ?? 0)} icono={ClipboardList} tono="advertencia" detalle="Suma de los evaluados" />
          <Indicador titulo="Llegadas tarde" valor={numero(e.faltas.tarde ?? 0)} icono={ClipboardList} tono="neutro" detalle="Suma de los evaluados" />
        </div>
      ) : null}

      <Panel titulo="Por secretaría" detalle={`Período ${actual.periodo}`}>
        <Tabla
          columnas={[{ titulo: "Secretaría" }, { titulo: "Evaluados", derecha: true }, { titulo: "Puntaje promedio", derecha: true }, { titulo: "Recontratados", derecha: true }]}
          filas={e.porSecretaria.map((s) => [nombre(s.secretaria), numero(s.evaluados), promedio(s.promedio), numero(s.recontratados)])}
        />
      </Panel>

      <section aria-labelledby="titulo-periodos" className="space-y-4">
        <TituloSeccion id="titulo-periodos">Todos los períodos</TituloSeccion>
        {conMes.length > 1 ? (
          <Panel titulo="Puntaje promedio por período">
            <Lineas
              titulo="Puntaje promedio por período"
              desdeCero={false}
              valor={decimal}
              etiquetaFecha={(f) => conMes.find((x) => x.mes === f)?.periodo ?? f}
              series={[{ nombre: "Puntaje promedio", color: colorSerie(1), puntos: conMes.map((x) => ({ fecha: x.mes!, cantidad: x.promedio! })) }]}
            />
          </Panel>
        ) : null}
        <Tabla
          columnas={[
            { titulo: "Período" },
            { titulo: "En la planilla", derecha: true },
            { titulo: "Evaluados", derecha: true },
            { titulo: "Puntaje promedio", derecha: true },
            { titulo: "Recontratados", derecha: true },
            { titulo: "No recontratados", derecha: true },
          ]}
          filas={[...periodos].reverse().map((x) => [x.periodo, numero(x.total), numero(x.evaluados), promedio(x.promedio), numero(x.recontratados), numero(x.no_recontratados)])}
        />
      </section>
    </div>
  );
}
