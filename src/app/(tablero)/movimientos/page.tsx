import type { Metadata } from "next";
import { ArrowRightLeft, Scale, UserMinus, UserPlus } from "lucide-react";
import { colorSerie, Columnas, Lineas, Ranking, Tabla } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, Indicador, Panel, TituloSeccion } from "@/components/ui";
import { RANGOS_ANTIGUEDAD, RANGOS_EDAD } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { Procedencia, SinFuente } from "@/features/indicadores/components/fuente";
import { FiltrosPagina } from "@/features/indicadores/components/selector";
import { lecturas, movimientos, rangoMovimientos, reubicaciones } from "@/features/indicadores/consultas";
import { opcionesDePeriodo, resolverPeriodo, serieMensual } from "@/features/indicadores/periodo";
import type { Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { mesLargo } from "@/lib/fechas";
import { conSigno, numero, SIN_DATO } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Movimientos" };

const ordenar = (datos: { etiqueta: string; cantidad: number }[], orden: readonly string[]) =>
  orden.map((etiqueta) => ({ etiqueta, cantidad: datos.find((d) => d.etiqueta === etiqueta)?.cantidad ?? 0 }));

export default async function PaginaMovimientos({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const fuentes = await lecturas(q, ["altas", "bajas", "reubicaciones"]);
    const rango = await rangoMovimientos(q);
    if (!rango) return null;
    const periodo = resolverPeriodo(p.anio, rango.anios, rango.ultimo);
    const [m, r] = await Promise.all([movimientos(q, periodo), reubicaciones(q, periodo)]);
    return { fuentes, rango, periodo, m, r };
  });
  if (!datos) return <SinFuente antetitulo="Movimientos" titulo="Altas, bajas y reubicaciones" fuentes={["altas", "bajas", "reubicaciones"]} />;
  const { fuentes, rango, periodo, m, r } = datos;
  const { altas, bajas } = m.totales;
  const nombre = (s: string) => (s === SIN_DATO ? "Sin dato" : nombrePropio(s));

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <div className="space-y-5">
        <EncabezadoPagina
          antetitulo="Movimientos"
          titulo="Altas, bajas y reubicaciones"
          descripcion={
            <>
              Ingresos y egresos de personal según las planillas de altas y bajas de Civitas, y los pases entre reparticiones, en {periodo.etiqueta}.
              <Procedencia fuentes={fuentes} />
            </>
          }
        />
        <FiltrosPagina etiqueta="Período" campos={[{ nombre: "anio", etiqueta: "Período", valor: periodo.valor, opciones: opcionesDePeriodo(rango.anios, rango.ultimo) }]} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador titulo="Altas" valor={numero(altas)} icono={UserPlus} detalle="Ingresos en el período" />
        <Indicador titulo="Bajas" valor={numero(bajas)} icono={UserMinus} tono="advertencia" detalle="Egresos en el período" />
        <Indicador titulo="Saldo" valor={conSigno(altas - bajas)} icono={Scale} tono="neutro" detalle="Altas menos bajas" />
        <Indicador titulo="Reubicaciones" valor={numero(m.totales.reubicaciones)} icono={ArrowRightLeft} tono="neutro" detalle="Pases iniciados en el período" />
      </div>

      <Panel titulo="Altas y bajas por mes" detalle="Según la fecha de ingreso o de egreso">
        <Lineas
          titulo="Altas y bajas por mes"
          etiquetaFecha={mesLargo}
          series={[
            { nombre: "Altas", color: colorSerie(1), puntos: serieMensual(periodo, m.porMes, "alta") },
            { nombre: "Bajas", color: colorSerie(2), puntos: serieMensual(periodo, m.porMes, "baja") },
          ]}
        />
      </Panel>

      <section aria-labelledby="titulo-bajas" className="space-y-4">
        <TituloSeccion id="titulo-bajas">Bajas</TituloSeccion>
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel titulo="Motivo de la baja" detalle={`${numero(bajas)} bajas`}>
            <Ranking datos={m.motivos} total={bajas} nombre={nombre} color={colorSerie(2)} unidad="bajas" />
          </Panel>
          <Panel titulo="Bajas por secretaría">
            <Ranking datos={m.bajasSecretaria} total={bajas} nombre={nombre} color={colorSerie(2)} limite={8} unidad="bajas" />
          </Panel>
          <Panel titulo="Años trabajados al irse" detalle="Antigüedad en el municipio al momento de la baja">
            <Columnas datos={ordenar(m.antiguedad, RANGOS_ANTIGUEDAD)} total={bajas} color={colorSerie(2)} etiquetaEje="Años trabajados" />
          </Panel>
          <Panel titulo="Edad al irse">
            <Columnas datos={ordenar(m.edadBaja, RANGOS_EDAD)} total={bajas} color={colorSerie(2)} etiquetaEje="Edad en años" />
          </Panel>
        </div>
      </section>

      <section aria-labelledby="titulo-altas" className="space-y-4">
        <TituloSeccion id="titulo-altas">Altas</TituloSeccion>
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel titulo="Altas por convenio" detalle={`${numero(altas)} altas`}>
            <Ranking datos={m.altasConvenio} total={altas} nombre={nombre} unidad="altas" />
          </Panel>
          <Panel titulo="Altas por secretaría">
            <Ranking datos={m.altasSecretaria} total={altas} nombre={nombre} limite={8} unidad="altas" />
          </Panel>
        </div>
      </section>

      <section aria-labelledby="titulo-reubicaciones" className="space-y-4">
        <TituloSeccion id="titulo-reubicaciones">Reubicaciones</TituloSeccion>
        <div className="grid gap-5 lg:grid-cols-3">
          <Panel titulo="Estado del trámite" detalle={`${numero(m.totales.reubicaciones)} pases`}>
            <Ranking datos={r.estados} total={m.totales.reubicaciones} nombre={nombre} color={colorSerie(3)} unidad="pases" />
          </Panel>
          <Panel titulo="Motivo">
            <Ranking datos={r.motivos} total={m.totales.reubicaciones} nombre={nombre} color={colorSerie(3)} unidad="pases" />
          </Panel>
          <Panel titulo="Quién lo pidió">
            <Ranking datos={r.solicita} total={m.totales.reubicaciones} nombre={nombre} color={colorSerie(3)} unidad="pases" />
          </Panel>
        </div>
        {r.flujos.length ? (
          <Panel titulo="De qué secretaría a cuál" detalle="Los pases más frecuentes">
            <Tabla
              columnas={[{ titulo: "Desde" }, { titulo: "Hacia" }, { titulo: "Pases", derecha: true }]}
              filas={r.flujos.map((f) => [nombre(f.origen), f.origen === f.destino ? "La misma secretaría" : nombre(f.destino), numero(f.cantidad)])}
            />
          </Panel>
        ) : null}
      </section>
    </div>
  );
}
