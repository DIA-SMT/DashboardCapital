import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import { Tabla } from "@/components/graficos";
import { CONTENEDOR, EncabezadoPagina, EstadoVacio, Panel, TituloSeccion } from "@/components/ui";
import { FormInforme } from "@/features/informes/components/formulario";
import { listarInformes } from "@/features/informes/consultas";
import { rangoAuditorias, rangoMovimientos } from "@/features/indicadores/consultas";
import { opcionesDeFiltro } from "@/features/tablero/consultas";
import { listarCortes } from "@/features/tablero/filtros";
import { exigirUsuario } from "@/lib/auth/sesion";
import { conBase } from "@/lib/db";
import { fechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Informes" };

/** Informes redactados por Migue con las cifras del tablero (D-017). */
export default async function PaginaInformes() {
  await exigirUsuario();
  const { anios, secretarias, informes } = await conBase(async (q) => {
    const [mov, aud, cortes, informes] = await Promise.all([rangoMovimientos(q), rangoAuditorias(q), listarCortes(q), listarInformes(q)]);
    const anios = [...new Set([...(mov?.anios ?? []), ...(aud?.anios ?? [])])].sort((a, b) => b - a);
    const secretarias = cortes.length ? (await opcionesDeFiltro(q, cortes[0].id)).secretarias : [];
    return { anios, secretarias, informes };
  });

  return (
    <div className={`${CONTENEDOR} space-y-6 pt-8`}>
      <EncabezadoPagina
        antetitulo="Informes"
        titulo="Informes con Migue"
        descripcion="Elegí el tema y Migue redacta un informe con las cifras del tablero, listo para descargar en PDF. Revisalo antes de enviarlo: las tablas tienen las cifras tal cual."
      />

      <Panel titulo="Nuevo informe">
        <FormInforme anios={anios} secretarias={secretarias} />
      </Panel>

      <section aria-labelledby="titulo-anteriores" className="space-y-4">
        <TituloSeccion id="titulo-anteriores">Informes anteriores</TituloSeccion>
        {informes.length ? (
          <Tabla
            columnas={[{ titulo: "Informe" }, { titulo: "Pedido por" }, { titulo: "Fecha" }]}
            filas={informes.map((i) => [
              <Link key={i.id} href={`/informes/${i.id}`} className="font-semibold text-primario-oscuro underline-offset-2 hover:underline">
                {i.titulo}
              </Link>,
              i.autor,
              fechaHora(i.creado_at),
            ])}
          />
        ) : (
          <EstadoVacio icono={FileText} titulo="Todavía no hay informes" ayuda="El primero que generes va a quedar acá, para volver a verlo o descargarlo." />
        )}
      </section>
    </div>
  );
}
