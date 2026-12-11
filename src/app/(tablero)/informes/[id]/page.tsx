import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { Tabla } from "@/components/graficos";
import { Aviso, CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO, CONTENEDOR, EncabezadoPagina, Panel, TituloSeccion } from "@/components/ui";
import { GraficoInforme } from "@/features/informes/components/grafico";
import { graficosDe } from "@/features/informes/graficos";
import { leerInforme } from "@/features/informes/consultas";
import { avisosDe, tablasDe } from "@/features/informes/redactar";
import { TextoMigue } from "@/features/migue/components/texto-migue";
import { exigirUsuario } from "@/lib/auth/sesion";
import { conBase } from "@/lib/db";
import { fechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Informe" };

export default async function PaginaInforme(props: PageProps<"/informes/[id]">) {
  await exigirUsuario();
  const { id } = await props.params;
  const informe = await conBase((q) => leerInforme(q, id));
  if (!informe) notFound();
  const avisos = avisosDe(informe.datos);
  const tablas = tablasDe(informe.datos);
  const graficos = graficosDe(informe.datos);

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <EncabezadoPagina
        antetitulo="Informe"
        titulo={informe.titulo}
        descripcion={`Generado el ${fechaHora(informe.creado_at)} por ${informe.autor}${informe.modelo ? ", redactado por Migue" : ", sin el asistente de redacción"}.`}
        acciones={
          <div className="flex flex-wrap gap-2">
            <Link href="/informes" className={CLASE_BOTON_SECUNDARIO}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Informes
            </Link>
            {/* Un <a> y no un Link: es un archivo, no una página. */}
            <a href={`/informes/${informe.id}/pdf`} className={CLASE_BOTON_PRIMARIO}>
              <Download aria-hidden="true" className="size-4" />
              Descargar PDF
            </a>
          </div>
        }
      />

      {avisos.map((a) => (
        <Aviso key={a} tipo="advertencia">
          {a}
        </Aviso>
      ))}

      <Panel titulo="Texto del informe" detalle={informe.modelo ? "Lo redactó Migue con las cifras de abajo: revisalo antes de enviarlo." : undefined}>
        <div className="max-w-3xl text-[15px] leading-relaxed text-texto [&_p.font-semibold]:pt-2 [&_p.font-semibold]:font-display [&_p.font-semibold]:text-lg [&_p.font-semibold]:text-institucional">
          <TextoMigue texto={informe.texto} />
        </div>
      </Panel>

      {graficos.length ? (
        <section aria-labelledby="titulo-graficos" className="space-y-4">
          <TituloSeccion id="titulo-graficos">Gráficos</TituloSeccion>
          {/* dense: un gráfico angosto que viene después llena el hueco que deja uno ancho. */}
          <div className="grid gap-5 lg:grid-flow-row-dense lg:grid-cols-2">
            {graficos.map((g) => (
              <Panel key={g.titulo} titulo={g.titulo} detalle={g.detalle} className={g.tipo === "lineas" ? "lg:col-span-2" : ""}>
                <GraficoInforme grafico={g} />
              </Panel>
            ))}
          </div>
        </section>
      ) : null}

      {tablas.length ? (
        <section aria-labelledby="titulo-cifras" className="space-y-4">
          <TituloSeccion id="titulo-cifras">Las cifras</TituloSeccion>
          <div className="grid gap-5 lg:grid-cols-2">
            {tablas.map((t) => (
              <Panel key={t.titulo} titulo={t.titulo} detalle={t.detalle}>
                <Tabla columnas={t.columnas} filas={t.filas} />
              </Panel>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
