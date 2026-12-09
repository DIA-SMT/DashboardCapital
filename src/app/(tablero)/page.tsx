import type { Metadata } from "next";
import { ArrowLeftRight, CalendarClock, Cake, UsersRound, Venus } from "lucide-react";
import { colorSerie, Dona, Lineas, Ranking } from "@/components/graficos";
import { CONTENEDOR, Indicador, Panel } from "@/components/ui";
import { GRUPOS } from "@/domain/dotacion";
import { nombrePropio } from "@/domain/nombres";
import { CabeceraTablero, SinCortes } from "@/features/tablero/components/cabecera";
import { compararConAnterior, contarPor, evolucion, opcionesDeFiltro, resumen } from "@/features/tablero/consultas";
import { aQuery, resolverFiltro, type Parametros } from "@/features/tablero/filtros";
import { conBase } from "@/lib/db";
import { fecha as formatoFecha } from "@/lib/fechas";
import { conSigno, decimal, numero, SIN_DATO, textoPorcentaje } from "@/lib/formato";
import { exigirUsuario } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Resumen" };

export default async function PaginaResumen({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirUsuario();
  const p = await searchParams;
  const datos = await conBase(async (q) => {
    const r = await resolverFiltro(q, p);
    if (!r) return null;
    const { filtro } = r;
    const [res, comparacion, porGrupo, porSecretaria, evo, opciones] = await Promise.all([
      resumen(q, filtro),
      compararConAnterior(q, filtro),
      contarPor(q, filtro, "grupo"),
      contarPor(q, filtro, filtro.secretaria ? "reparticion" : "secretaria"),
      evolucion(q, filtro, "grupo"),
      opcionesDeFiltro(q, filtro.corteId),
    ]);
    return { ...r, res, comparacion, porGrupo, porSecretaria, evo, opciones };
  });
  if (!datos) return <SinCortes />;
  const { filtro, cortes, res, comparacion, porGrupo, porSecretaria, evo, opciones } = datos;
  const variacion = comparacion ? res.total - comparacion.total_anterior : null;
  const porciones = GRUPOS.map((g, i) => ({ etiqueta: nombrePropio(g), cantidad: porGrupo.find((d) => d.etiqueta === g)?.cantidad ?? 0, color: colorSerie(i + 1) })).filter(
    (d) => d.cantidad > 0,
  );
  const q = aQuery(filtro);

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <CabeceraTablero antetitulo="Dirección de Capital Humano" titulo="Resumen de la dotación" filtro={filtro} cortes={cortes} opciones={opciones} />

      <section aria-label="Indicadores principales" className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <Indicador
          titulo="Agentes en la dotación"
          valor={numero(res.total)}
          icono={UsersRound}
          detalle={
            variacion !== null && comparacion ? (
              <>
                {conSigno(variacion)} desde el {formatoFecha(comparacion.fecha)}
              </>
            ) : (
              "Primer corte cargado"
            )
          }
          href={`/dotacion${q}`}
        />
        <Indicador
          titulo="Altas y bajas desde el corte anterior"
          valor={comparacion ? `${numero(comparacion.altas)} / ${numero(comparacion.bajas)}` : SIN_DATO}
          icono={ArrowLeftRight}
          tono="neutro"
          detalle={comparacion ? "Altas / bajas por legajo" : "Hace falta un corte anterior"}
          href={`/evolucion${aQuery(filtro, { conCorte: false })}`}
        />
        <Indicador
          titulo="Edad promedio"
          valor={res.edad_promedio !== null ? `${decimal(res.edad_promedio)} años` : SIN_DATO}
          icono={Cake}
          tono="neutro"
          detalle="A la fecha del corte"
          href={`/perfil${q}`}
        />
        <Indicador
          titulo="Mujeres"
          valor={textoPorcentaje(res.mujeres, res.mujeres + res.varones)}
          icono={Venus}
          tono="neutro"
          detalle={`${numero(res.mujeres)} mujeres y ${numero(res.varones)} varones`}
          href={`/perfil${q}`}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel titulo="Por convenio" detalle="Agentes de cada grupo de convenio" className="lg:col-span-2">
          <Dona datos={porciones} total={res.total} centro={numero(res.total)} detalleCentro="agentes" />
        </Panel>
        <Panel
          titulo={filtro.secretaria ? "Por repartición" : "Por secretaría"}
          detalle={filtro.secretaria ? `Reparticiones de ${nombrePropio(filtro.secretaria)}` : "Secretaría de la que depende cada agente"}
          className="lg:col-span-3"
        >
          <Ranking datos={porSecretaria} total={res.total} limite={8} nombre={nombrePropio} />
        </Panel>
      </div>

      <Panel
        titulo="Evolución de la dotación"
        detalle={evo.conHistorico ? "Total de agentes en cada corte y en los registros anteriores de la planilla" : "Total de agentes en cada corte, con el filtro elegido"}
        acciones={<CalendarClock aria-hidden="true" className="size-5 text-icono" />}
      >
        <Lineas titulo="Evolución del total de agentes" series={[{ nombre: "Agentes", color: colorSerie(1), puntos: evo.total }]} desdeCero={false} />
      </Panel>

      {res.fuera_de_dotacion > 0 ? (
        <p className="text-xs text-texto-secundario">
          El corte tiene además {numero(res.fuera_de_dotacion)} {res.fuera_de_dotacion === 1 ? "agente" : "agentes"} en convenios que no se cuentan en la dotación
          (proceso de baja, adscriptos o códigos sin clasificar). Se revisan en Datos → Convenios.
        </p>
      ) : null}
    </div>
  );
}
