import type { Metadata } from "next";
import { colorSerie, Columnas, Dona, Ranking } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, Panel } from "@/components/ui";
import { RANGOS_EDAD } from "@/domain/dotacion";
import { ETAPAS_SELECCION } from "@/domain/fuentes";
import { nombrePropio } from "@/domain/nombres";
import { Procedencia, SinFuente } from "@/features/indicadores/components/fuente";
import { FiltrosPagina } from "@/features/indicadores/components/selector";
import { conteos, grupos, lecturas } from "@/features/indicadores/consultas";
import type { Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { numero, textoPorcentaje } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Selección" };

const ordenar = (datos: { etiqueta: string; cantidad: number }[], orden: readonly string[]) =>
  orden.map((etiqueta) => ({ etiqueta, cantidad: datos.find((d) => d.etiqueta === etiqueta)?.cantidad ?? 0 }));

export default async function PaginaSeleccion({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const pedido = Array.isArray(p.proceso) ? p.proceso[0] : p.proceso;
  const datos = await conBase(async (q) => {
    const fuentes = await lecturas(q, ["seleccion"]);
    const procesos = await grupos(q, "seleccion");
    if (!procesos.length) return null;
    const proceso = procesos.find((x) => x === pedido) ?? procesos[0];
    return { fuentes, procesos, proceso, c: await conteos(q, "seleccion", proceso) };
  });
  if (!datos) return <SinFuente antetitulo="Selección" titulo="Selección de personal" fuentes={["seleccion"]} />;
  const { fuentes, procesos, proceso, c } = datos;
  const etapas = ordenar(c.get("etapa") ?? [], ETAPAS_SELECCION).filter((e, i) => i === 0 || e.cantidad > 0);
  const postulaciones = etapas[0]?.cantidad ?? 0;
  const sexo = (c.get("sexo") ?? []).map((d) => ({
    etiqueta: d.etiqueta === "FEMENINO" ? "Mujeres" : d.etiqueta === "MASCULINO" ? "Varones" : "Otro",
    cantidad: d.cantidad,
    color: d.etiqueta === "FEMENINO" ? colorSerie(2) : d.etiqueta === "MASCULINO" ? colorSerie(1) : colorSerie(0),
  }));
  const conSexo = sexo.reduce((s, d) => s + d.cantidad, 0);
  const promedios = [...(c.get("promedio") ?? [])].sort((a, b) => Number(a.etiqueta) - Number(b.etiqueta));

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <div className="space-y-5">
        <EncabezadoPagina
          antetitulo="Selección"
          titulo="Selección de personal"
          descripcion={
            <>
              Postulaciones y entrevistas de cada proceso. Solo se guardan cantidades: ni nombres, ni contactos, ni CV.
              <Procedencia fuentes={fuentes} />
            </>
          }
        />
        <FiltrosPagina
          etiqueta="Proceso de selección"
          campos={[
            {
              nombre: "proceso",
              etiqueta: "Proceso",
              valor: proceso === procesos[0] ? "" : proceso,
              opciones: procesos.map((x, i) => ({ valor: i === 0 ? "" : x, texto: x })),
            },
          ]}
        />
      </div>

      <Panel titulo="Embudo del proceso" detalle="Cuántas personas llegaron a cada etapa, sobre el total de postulaciones">
        <Ranking datos={etapas} total={postulaciones} unidad="personas" />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel titulo="Género" detalle={`${numero(conSexo)} postulantes con el dato`}>
          <Dona datos={sexo} total={conSexo} centro={numero(postulaciones)} detalleCentro="postulantes" />
        </Panel>
        <Panel titulo="Edad" detalle="Postulantes por rango de edad">
          <Columnas datos={ordenar(c.get("rango_edad") ?? [], RANGOS_EDAD)} total={postulaciones} etiquetaEje="Edad en años" />
        </Panel>
        <Panel titulo="Nivel educativo">
          <Ranking datos={c.get("nivel_educativo") ?? []} total={postulaciones} nombre={nombrePropio} unidad="postulantes" />
        </Panel>
        <Panel titulo="Localidad">
          <Ranking datos={c.get("localidad") ?? []} total={postulaciones} nombre={nombrePropio} limite={8} unidad="postulantes" />
        </Panel>
      </div>

      {promedios.length ? (
        <Panel
          titulo="Puntaje de la entrevista"
          detalle={`Promedio redondeado de ${numero(promedios.reduce((s, d) => s + d.cantidad, 0))} entrevistados (${textoPorcentaje(
            promedios.reduce((s, d) => s + d.cantidad, 0),
            postulaciones,
          )} de las postulaciones)`}
        >
          <Columnas datos={promedios} total={promedios.reduce((s, d) => s + d.cantidad, 0)} color={colorSerie(3)} etiquetaEje="Puntaje" />
        </Panel>
      ) : null}
    </div>
  );
}
