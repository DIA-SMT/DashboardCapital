import type { Metadata } from "next";
import { Ranking, Tabla } from "@/components/graficos";
import { CONTENEDOR, Panel } from "@/components/ui";
import { GRUPOS } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { CabeceraTablero, SinCortes } from "@/features/tablero/components/cabecera";
import { contarPor, opcionesDeFiltro, resumen, secretariaPorGrupo } from "@/features/tablero/consultas";
import { aQuery, resolverFiltro, type Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { numero } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Estructura" };

export default async function PaginaEstructura({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const r = await resolverFiltro(q, p);
    if (!r) return null;
    const f = r.filtro;
    const [res, porSecretaria, porReparticion, cruce, opciones] = await Promise.all([
      resumen(q, f),
      contarPor(q, f, "secretaria"),
      contarPor(q, f, "reparticion"),
      secretariaPorGrupo(q, f),
      opcionesDeFiltro(q, f.corteId),
    ]);
    return { ...r, res, porSecretaria, porReparticion, cruce, opciones };
  });
  if (!datos) return <SinCortes />;
  const { filtro, cortes, res, porSecretaria, porReparticion, cruce, opciones } = datos;

  const grupos = GRUPOS.filter((g) => cruce.some((c) => c.grupo === g));
  const secretarias = porSecretaria.map((s) => s.etiqueta);
  const celda = (s: string, g: string) => cruce.find((c) => c.secretaria === s && c.grupo === g)?.cantidad ?? 0;
  const codigoReparticion = new Map(opciones.reparticiones.map((r) => [r.nombre, r.codigo]));

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <CabeceraTablero
        antetitulo="Estructura"
        titulo="Secretarías y reparticiones"
        descripcion="Dónde está la dotación según la repartición de la que depende cada agente. Tocá una secretaría o repartición para filtrar todo el tablero."
        filtro={filtro}
        cortes={cortes}
        opciones={opciones}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel titulo="Por secretaría" detalle={`${numero(porSecretaria.length)} secretarías`}>
          <Ranking
            datos={porSecretaria}
            total={res.total}
            limite={15}
            nombre={nombrePropio}
            enlace={(d) => (filtro.secretaria ? null : `/estructura${aQuery({ ...filtro, secretaria: d.etiqueta, reparticion: null })}`)}
          />
        </Panel>
        <Panel titulo="Por repartición" detalle={`${numero(porReparticion.length)} reparticiones`}>
          <Ranking
            datos={porReparticion}
            total={res.total}
            limite={15}
            nombre={nombrePropio}
            enlace={(d) => {
              const codigo = codigoReparticion.get(d.etiqueta);
              return codigo && !filtro.reparticion ? `/estructura${aQuery({ ...filtro, reparticion: codigo })}` : null;
            }}
          />
        </Panel>
      </div>

      <Panel titulo="Secretaría por convenio" detalle="Cantidad de agentes de cada grupo de convenio en cada secretaría">
        <Tabla
          columnas={[{ titulo: "Secretaría" }, ...grupos.map((g) => ({ titulo: nombrePropio(g), derecha: true })), { titulo: "Total", derecha: true }]}
          filas={secretarias.map((s) => [
            nombrePropio(s),
            ...grupos.map((g) => numero(celda(s, g))),
            <strong key="t" className="text-institucional">
              {numero(grupos.reduce((t, g) => t + celda(s, g), 0))}
            </strong>,
          ])}
          pie={["Total", ...grupos.map((g) => numero(cruce.filter((c) => c.grupo === g).reduce((t, c) => t + c.cantidad, 0))), numero(res.total)]}
        />
      </Panel>
    </div>
  );
}
