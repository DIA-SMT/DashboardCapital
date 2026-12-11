import { Suspense } from "react";
import { PieInstitucional } from "@/components/ui";
import { MigueTablero } from "@/features/migue/components/migue-tablero";
import { exigirUsuario } from "@/lib/auth/sesion";
import { temaElegido } from "@/lib/tema";
import { Navegacion } from "./navegacion";

/** Barra superior blanca con la marca de la ciudad y las secciones (como DimTest). */
export default async function LayoutTablero({ children }: { children: React.ReactNode }) {
  // Cada página vuelve a pedir la sesión: el layout no es la barrera (estándar DIA 03 §5).
  const usuario = await exigirUsuario();
  return (
    // data-hoja: lo que da vuelta al cambiar el tema (BotonTema).
    <div data-hoja className="fondo-app flex min-h-dvh flex-col">
      {/* La barra lee los filtros de la URL para conservarlos al cambiar de sección. */}
      <Suspense fallback={<div className="h-[73px] border-b border-borde bg-superficie" />}>
        <Navegacion nombre={usuario.nombre} administra={usuario.administra} tema={await temaElegido()} />
      </Suspense>
      {/* Abajo queda lugar para la burbuja de Migue, que flota en la esquina. */}
      <main id="contenido" className="flex-1 pb-24">
        {children}
      </main>
      <PieInstitucional />
      <MigueTablero administra={usuario.administra} />
    </div>
  );
}
