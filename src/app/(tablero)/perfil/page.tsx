import type { Metadata } from "next";
import { colorSerie, Columnas, Dona, Piramide, Ranking } from "@/components/graficos";
import { CONTENEDOR, Panel } from "@/components/ui";
import { RANGOS_EDAD } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { CabeceraTablero, SinCortes } from "@/features/tablero/components/cabecera";
import { contarPor, opcionesDeFiltro, piramide, resumen, SIN_DATO } from "@/features/tablero/consultas";
import { resolverFiltro, type Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { decimal, numero } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Perfil" };

/** Orden de los niveles educativos, de menor a mayor, para leerlos como escala. */
const ORDEN_NIVEL = ["PRIMARIO", "POST PRIMARIO", "SECUNDARIO", "CURSO DE CAPACITACION", "TITULO DE IDONEIDAD", "TERCIARIO", "UNIVERSITARIO", "NO TRAMITADO"];

export default async function PaginaPerfil({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const r = await resolverFiltro(q, p);
    if (!r) return null;
    const f = r.filtro;
    const [res, filas, porNivel, porTitulo, porLocalidad, porSexo, opciones] = await Promise.all([
      resumen(q, f),
      piramide(q, f),
      contarPor(q, f, "nivel_titulo"),
      contarPor(q, f, "titulo"),
      contarPor(q, f, "localidad"),
      contarPor(q, f, "sexo"),
      opcionesDeFiltro(q, f.corteId),
    ]);
    return { ...r, res, filas, porNivel, porTitulo, porLocalidad, porSexo, opciones };
  });
  if (!datos) return <SinCortes />;
  const { filtro, cortes, res, filas, porNivel, porTitulo, porLocalidad, porSexo, opciones } = datos;

  const piramideOrdenada = RANGOS_EDAD.map((r) => filas.find((f) => f.rango === r) ?? { rango: r, mujeres: 0, varones: 0 });
  const otros = porSexo.filter((s) => s.etiqueta !== "FEMENINO" && s.etiqueta !== "MASCULINO");
  const sexo = [
    { etiqueta: "Varones", cantidad: res.varones, color: colorSerie(1) },
    { etiqueta: "Mujeres", cantidad: res.mujeres, color: colorSerie(2) },
    ...otros.map((o) => ({ etiqueta: o.etiqueta === SIN_DATO ? "Sin dato" : "Otro", cantidad: o.cantidad, color: colorSerie(0) })),
  ].filter((d) => d.cantidad > 0);
  const niveles = [...porNivel].sort((a, b) => {
    const ia = ORDEN_NIVEL.indexOf(a.etiqueta);
    const ib = ORDEN_NIVEL.indexOf(b.etiqueta);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.cantidad - a.cantidad;
  });
  const titulos = porTitulo.filter((t) => t.etiqueta !== "NO PRESENTADO" && t.etiqueta !== SIN_DATO);
  const sinTitulo = res.total - titulos.reduce((s, t) => s + t.cantidad, 0);

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <CabeceraTablero
        antetitulo="Perfil"
        titulo="Edad, género, formación y domicilio"
        descripcion="Características de las personas que forman la dotación."
        filtro={filtro}
        cortes={cortes}
        opciones={opciones}
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel
          titulo="Edad por sexo"
          detalle={res.edad_promedio !== null ? `Edad promedio: ${decimal(res.edad_promedio)} años` : "Sin datos de edad"}
          className="lg:col-span-3"
        >
          <Piramide filas={piramideOrdenada} />
        </Panel>
        <Panel titulo="Sexo" detalle="Según el registro de legajos" className="lg:col-span-2">
          <Dona datos={sexo} total={res.total} centro={numero(res.total)} detalleCentro="agentes" />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel titulo="Nivel educativo" detalle="Nivel del título presentado en el legajo">
          <Columnas datos={niveles.map((n) => ({ ...n, etiqueta: nombrePropio(n.etiqueta) }))} total={res.total} />
        </Panel>
        <Panel titulo="Títulos más frecuentes" detalle={`Entre quienes presentaron título · ${numero(sinTitulo)} sin título presentado`}>
          <Ranking datos={titulos} total={res.total} limite={10} nombre={nombrePropio} vacio="Nadie presentó título con este filtro." />
        </Panel>
      </div>

      <Panel titulo="Localidad de domicilio" detalle="Según el domicilio registrado en el legajo">
        <Ranking datos={porLocalidad} total={res.total} limite={8} nombre={nombrePropio} />
      </Panel>
    </div>
  );
}
