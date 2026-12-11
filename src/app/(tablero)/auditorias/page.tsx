import type { Metadata } from "next";
import { ClipboardCheck, UserX } from "lucide-react";
import { colorSerie, Lineas, Ranking, Tabla } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, Indicador, Panel, TituloSeccion } from "@/components/ui";
import { nombrePropio } from "@/domain/nombres";
import { Procedencia, SinFuente } from "@/features/indicadores/components/fuente";
import { FiltrosPagina } from "@/features/indicadores/components/selector";
import { controles, lecturas, rangoAuditorias } from "@/features/indicadores/consultas";
import { mesesDe, opcionesDePeriodo, resolverPeriodo } from "@/features/indicadores/periodo";
import type { Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { mesLargo } from "@/lib/fechas";
import { decimal, numero, porcentaje, SIN_DATO } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Auditorías" };

const conPorcentaje = (n: number) => `${decimal(n)} %`;

/** Auditorías laborales de presentismo (D-015). */
export default async function PaginaAuditorias({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const fuentes = await lecturas(q, ["controles"]);
    const rango = await rangoAuditorias(q);
    if (!rango) return null;
    const periodo = resolverPeriodo(p.anio, rango.anios, rango.ultimo);
    const c = await controles(q, periodo);
    return { fuentes, rango, periodo, c };
  });
  if (!datos) return <SinFuente antetitulo="Auditorías" titulo="Auditorías laborales" fuentes={["controles"]} />;
  const { fuentes, rango, periodo, c } = datos;
  const nombre = (s: string) => (s === SIN_DATO ? "Sin dato" : nombrePropio(s));
  const ausentismo = porcentaje(c.totales.ausentes, c.totales.auditados);
  const porMes = new Map(c.porMes.map((x) => [x.mes, x]));
  const ausentismoMensual = mesesDe(periodo)
    .filter((mes) => porMes.get(mes)?.auditados)
    .map((mes) => ({ fecha: mes, cantidad: porcentaje(porMes.get(mes)!.ausentes, porMes.get(mes)!.auditados) }));

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <div className="space-y-5">
        <EncabezadoPagina
          antetitulo="Auditorías"
          titulo="Auditorías laborales"
          descripcion={
            <>
              Controles de presentismo del Departamento de Auditoría Laboral, en {periodo.etiqueta}.
              <Procedencia fuentes={fuentes} />
            </>
          }
        />
        <FiltrosPagina etiqueta="Período" campos={[{ nombre: "anio", etiqueta: "Período", valor: periodo.valor, opciones: opcionesDePeriodo(rango.anios, rango.ultimo) }]} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Indicador titulo="Controles realizados" valor={numero(c.totales.controles)} icono={ClipboardCheck} detalle={`${numero(c.totales.auditados)} agentes auditados`} />
        <Indicador titulo="Ausentismo en los controles" valor={conPorcentaje(ausentismo)} icono={UserX} tono="advertencia" detalle={`${numero(c.totales.ausentes)} ausentes`} />
      </div>

      <section aria-labelledby="titulo-controles" className="space-y-4">
        <TituloSeccion id="titulo-controles">Controles de personal</TituloSeccion>
        <Panel titulo="Ausentismo por mes" detalle="Ausentes sobre auditados en los controles del mes">
          <Lineas titulo="Ausentismo por mes" etiquetaFecha={mesLargo} valor={conPorcentaje} series={[{ nombre: "Ausentismo", color: colorSerie(1), puntos: ausentismoMensual }]} />
        </Panel>
        <Panel titulo="Ausentismo por secretaría" detalle="De mayor a menor">
          <Tabla
            columnas={[{ titulo: "Secretaría" }, { titulo: "Controles", derecha: true }, { titulo: "Auditados", derecha: true }, { titulo: "Ausentes", derecha: true }, { titulo: "Ausentismo", derecha: true }]}
            filas={c.porSecretaria.map((s) => [nombre(s.secretaria), numero(s.controles), numero(s.auditados), numero(s.ausentes), conPorcentaje(porcentaje(s.ausentes, s.auditados))])}
            pie={["Total", numero(c.totales.controles), numero(c.totales.auditados), numero(c.totales.ausentes), conPorcentaje(ausentismo)]}
          />
        </Panel>
        <div className="grid gap-5 lg:grid-cols-3">
          <Panel titulo="Novedades registradas" detalle="Códigos de novedad del parte de auditoría">
            <Ranking datos={c.novedades} total={c.novedades.reduce((s, d) => s + d.cantidad, 0)} color={colorSerie(3)} unidad="novedades" vacio="No se registraron novedades." />
          </Panel>
          <Panel titulo="Turno del control" detalle={`${numero(c.totales.fin_de_semana)} en fin de semana`}>
            <Ranking datos={c.turnos} total={c.totales.controles} nombre={nombre} color={colorSerie(3)} unidad="controles" />
          </Panel>
          <Panel titulo="Tipo de control">
            <Ranking datos={c.tipos} total={c.totales.controles} nombre={nombre} color={colorSerie(3)} unidad="controles" />
          </Panel>
        </div>
      </section>

    </div>
  );
}
