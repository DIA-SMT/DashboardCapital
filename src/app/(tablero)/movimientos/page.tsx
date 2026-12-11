import type { Metadata } from "next";
import { Scale, UserMinus, UserPlus } from "lucide-react";
import { colorSerie, Columnas, Lineas, Ranking } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, Indicador, Panel, TituloSeccion } from "@/components/ui";
import { RANGOS_ANTIGUEDAD, RANGOS_EDAD } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { Procedencia, SinFuente } from "@/features/indicadores/components/fuente";
import { FiltrosPagina } from "@/features/indicadores/components/selector";
import { lecturas, movimientos, rangoMovimientos } from "@/features/indicadores/consultas";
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
    const fuentes = await lecturas(q, ["altas", "bajas"]);
    const rango = await rangoMovimientos(q);
    if (!rango) return null;
    const periodo = resolverPeriodo(p.anio, rango.anios, rango.ultimo);
    const m = await movimientos(q, periodo);
    return { fuentes, rango, periodo, m };
  });
  if (!datos) return <SinFuente antetitulo="Movimientos" titulo="Altas y bajas" fuentes={["altas", "bajas"]} />;
  const { fuentes, rango, periodo, m } = datos;
  const { altas, bajas } = m.totales;
  const nombre = (s: string) => (s === SIN_DATO ? "Sin dato" : nombrePropio(s));

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <div className="space-y-5">
        <EncabezadoPagina
          antetitulo="Movimientos"
          titulo="Altas y bajas"
          descripcion={
            <>
              Ingresos y egresos de personal según Civitas, en {periodo.etiqueta}.
              <Procedencia fuentes={fuentes} />
            </>
          }
        />
        <FiltrosPagina etiqueta="Período" campos={[{ nombre: "anio", etiqueta: "Período", valor: periodo.valor, opciones: opcionesDePeriodo(rango.anios, rango.ultimo) }]} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Indicador titulo="Altas" valor={numero(altas)} icono={UserPlus} detalle="Ingresos en el período" />
        <Indicador titulo="Bajas" valor={numero(bajas)} icono={UserMinus} tono="advertencia" detalle="Egresos en el período" />
        <Indicador titulo="Saldo" valor={conSigno(altas - bajas)} icono={Scale} tono="neutro" detalle="Altas menos bajas" />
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
    </div>
  );
}
