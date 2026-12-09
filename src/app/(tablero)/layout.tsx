import { Suspense } from "react";
import { PieInstitucional } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth/sesion";
import { Navegacion } from "./navegacion";

/** Barra superior blanca con la marca de la ciudad y las secciones (como DimTest). */
export default async function LayoutTablero({ children }: { children: React.ReactNode }) {
  // Cada página vuelve a pedir la sesión: el layout no es la barrera (estándar DIA 03 §5).
  const usuario = await exigirUsuario();
  return (
    <div className="flex min-h-dvh flex-col bg-fondo">
      {/* La barra lee los filtros de la URL para conservarlos al cambiar de sección. */}
      <Suspense fallback={<div className="h-[73px] border-b border-borde bg-superficie" />}>
        <Navegacion nombre={usuario.nombre} administra={usuario.administra} />
      </Suspense>
      <main id="contenido" className="flex-1 pb-12">
        {children}
      </main>
      <PieInstitucional />
    </div>
  );
}
