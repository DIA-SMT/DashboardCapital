import type { Metadata } from "next";
import { BadgeCheck, CircleHelp } from "lucide-react";
import { colorSerie, Columnas, Dona, Ranking } from "@/components/graficos";
import { CONTENEDOR, Indicador, Panel } from "@/components/ui";
import { GRUPOS, RANGOS_ANTIGUEDAD } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { CabeceraTablero, SinCortes } from "@/features/tablero/components/cabecera";
import { contarPor, opcionesDeFiltro, resumen, SIN_DATO } from "@/features/tablero/consultas";
import { resolverFiltro, type Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { numero, textoPorcentaje } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Dotación" };

export default async function PaginaDotacion({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const r = await resolverFiltro(q, p);
    if (!r) return null;
    const f = r.filtro;
    const [res, porGrupo, porCategoria, porFuncion, porAntiguedad, opciones] = await Promise.all([
      resumen(q, f),
      contarPor(q, f, "grupo"),
      contarPor(q, f, "categoria"),
      contarPor(q, f, "funcion"),
      contarPor(q, f, "rango_antiguedad"),
      opcionesDeFiltro(q, f.corteId),
    ]);
    return { ...r, res, porGrupo, porCategoria, porFuncion, porAntiguedad, opciones };
  });
  if (!datos) return <SinCortes />;
  const { filtro, cortes, res, porGrupo, porCategoria, porFuncion, porAntiguedad, opciones } = datos;

  const porciones = GRUPOS.map((g, i) => ({ etiqueta: nombrePropio(g), cantidad: porGrupo.find((d) => d.etiqueta === g)?.cantidad ?? 0, color: colorSerie(i + 1) })).filter(
    (d) => d.cantidad > 0,
  );
  // Categorías en orden numérico (es una escala), con «Sin dato» al final.
  const antiguedad = RANGOS_ANTIGUEDAD.map((r) => ({ etiqueta: r, cantidad: porAntiguedad.find((d) => d.etiqueta === r)?.cantidad ?? 0 }));
  const sinDatoAntiguedad = porAntiguedad.find((d) => d.etiqueta === SIN_DATO)?.cantidad ?? 0;
  const funciones = porFuncion.filter((d) => d.etiqueta !== "NO DECLARADA" && d.etiqueta !== SIN_DATO);
  const sinFuncion = res.total - res.con_funcion;

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <CabeceraTablero
        antetitulo="Dotación"
        titulo="Convenios, categorías y funciones"
        descripcion="Cómo se compone la dotación según el tipo de vínculo, la categoría de revista y la función declarada."
        filtro={filtro}
        cortes={cortes}
        opciones={opciones}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel titulo="Por convenio" detalle="Agentes de cada grupo de convenio">
          <Dona datos={porciones} total={res.total} centro={numero(res.total)} detalleCentro="agentes" />
        </Panel>
        <Panel titulo="Antigüedad" detalle={`Años desde el ingreso al municipio${sinDatoAntiguedad ? ` · ${numero(sinDatoAntiguedad)} sin dato` : ""}`}>
          <Columnas datos={antiguedad} total={res.total} etiquetaEje="Años" />
        </Panel>
      </div>

      {/* Hay decenas de categorías (cada escalafón tiene las suyas) y unas pocas concentran casi todo:
          un ranking se lee mejor que columnas. */}
      <Panel titulo="Por categoría" detalle={`Categoría de revista de cada agente · ${numero(porCategoria.length)} categorías distintas`}>
        <Ranking datos={porCategoria} total={res.total} limite={12} nombre={(c) => (c === SIN_DATO ? c : `Categoría ${c}`)} />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="grid content-start gap-3">
          <Indicador titulo="Con función declarada" valor={numero(res.con_funcion)} icono={BadgeCheck} detalle={`${textoPorcentaje(res.con_funcion, res.total)} de la dotación`} />
          <Indicador
            titulo="Sin función declarada"
            valor={numero(sinFuncion)}
            icono={CircleHelp}
            tono="neutro"
            detalle={`${textoPorcentaje(sinFuncion, res.total)} de la dotación`}
          />
        </div>
        <Panel titulo="Funciones declaradas" detalle="Las más frecuentes entre quienes tienen una función" className="lg:col-span-2">
          <Ranking datos={funciones} total={res.con_funcion} limite={10} nombre={nombrePropio} vacio="Nadie tiene función declarada con este filtro." />
        </Panel>
      </div>
    </div>
  );
}
