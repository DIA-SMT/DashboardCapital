import type { Metadata } from "next";
import { Accessibility, BriefcaseBusiness, UsersRound, Venus } from "lucide-react";
import { colorSerie, Columnas, Dona, Ranking } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, Indicador, Panel } from "@/components/ui";
import { RANGOS_EDAD } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { Procedencia, SinFuente } from "@/features/indicadores/components/fuente";
import { conteos, grupos, lecturas } from "@/features/indicadores/consultas";
import { conBase } from "@/lib/db";
import { numero, textoPorcentaje } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Censo" };

const ordenar = (datos: { etiqueta: string; cantidad: number }[], orden: readonly string[]) =>
  orden.map((etiqueta) => ({ etiqueta, cantidad: datos.find((d) => d.etiqueta === etiqueta)?.cantidad ?? 0 }));

export default async function PaginaCenso() {
  await exigirUsuario();
  const datos = await conBase(async (q) => {
    const fuentes = await lecturas(q, ["censo"]);
    const [grupo] = await grupos(q, "censo");
    if (!grupo) return null;
    return { fuentes, grupo, c: await conteos(q, "censo", grupo) };
  });
  if (!datos) return <SinFuente antetitulo="Censo" titulo="Censo del personal municipal" fuentes={["censo"]} />;
  const { fuentes, grupo, c } = datos;
  const total = c.get("total")?.[0]?.cantidad ?? 0;
  const cantidad = (dimension: string, categoria: string) => c.get(dimension)?.find((d) => d.etiqueta === categoria)?.cantidad ?? 0;
  const dona = (dimension: string) =>
    (c.get(dimension) ?? []).slice(0, 5).map((d, i) => ({ etiqueta: nombrePropio(d.etiqueta), cantidad: d.cantidad, color: colorSerie(i + 1) }));
  const sexo = [
    { etiqueta: "Varones", cantidad: cantidad("sexo", "MASCULINO"), color: colorSerie(1) },
    { etiqueta: "Mujeres", cantidad: cantidad("sexo", "FEMENINO"), color: colorSerie(2) },
    { etiqueta: "Otro", cantidad: cantidad("sexo", "OTRO"), color: colorSerie(0) },
  ].filter((d) => d.cantidad > 0);

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <EncabezadoPagina
        antetitulo="Censo"
        titulo={`Censo del personal municipal ${grupo}`}
        descripcion={
          <>
            Respuestas del censo al personal. Solo se guardan cantidades por respuesta; de la discapacidad, solo si se declaró o no.
            <Procedencia fuentes={fuentes} />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador titulo="Personas censadas" valor={numero(total)} icono={UsersRound} />
        <Indicador titulo="Mujeres" valor={textoPorcentaje(cantidad("sexo", "FEMENINO"), total)} icono={Venus} tono="neutro" detalle={`${numero(cantidad("sexo", "FEMENINO"))} personas`} />
        <Indicador
          titulo="Tienen otro trabajo"
          valor={textoPorcentaje(cantidad("otro_trabajo", "Sí"), total)}
          icono={BriefcaseBusiness}
          tono="neutro"
          detalle={`${numero(cantidad("otro_trabajo", "Sí"))} personas`}
        />
        <Indicador
          titulo="Declararon una discapacidad"
          valor={textoPorcentaje(cantidad("discapacidad", "Sí"), total)}
          icono={Accessibility}
          tono="neutro"
          detalle={`${numero(cantidad("discapacidad", "Sí"))} personas`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel titulo="Edad" detalle="Personas censadas por rango de edad">
          <Columnas datos={ordenar(c.get("rango_edad") ?? [], RANGOS_EDAD)} total={total} etiquetaEje="Edad en años" />
        </Panel>
        <Panel titulo="Género">
          <Dona datos={sexo} total={total} centro={numero(total)} detalleCentro="censados" />
        </Panel>
        <Panel titulo="Nivel educativo">
          <Ranking datos={c.get("nivel_educativo") ?? []} total={total} nombre={nombrePropio} unidad="personas" />
        </Panel>
        <Panel titulo="Modalidad de contratación">
          <Dona datos={dona("modalidad")} total={total} />
        </Panel>
        <Panel titulo="Dónde viven" detalle="Municipio del domicilio real">
          <Ranking datos={c.get("municipio") ?? []} total={total} nombre={nombrePropio} limite={8} unidad="personas" />
        </Panel>
        <Panel titulo="Horario de trabajo en el municipio">
          <Ranking datos={c.get("horario") ?? []} total={total} nombre={nombrePropio} unidad="personas" />
        </Panel>
        <Panel titulo="Estado civil">
          <Ranking datos={c.get("estado_civil") ?? []} total={total} nombre={nombrePropio} unidad="personas" />
        </Panel>
        <Panel titulo="Repartición donde trabajan" detalle="Las reparticiones con más censados">
          <Ranking datos={c.get("reparticion") ?? []} total={total} nombre={nombrePropio} limite={8} unidad="personas" />
        </Panel>
      </div>
    </div>
  );
}
