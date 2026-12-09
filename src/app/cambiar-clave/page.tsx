import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { PantallaIngreso } from "@/components/ingreso";
import { FormCambiarClave } from "@/features/acceso/components/formularios";
import { leerUsuario } from "@/lib/auth/sesion";

export const metadata = { title: "Tu contraseña" };

/**
 * Después de ingresar con la contraseña temporal, cada persona elige la suya (D-012). Después, se
 * cambia desde el menú de la cuenta, y ahí se pide la actual.
 */
export default async function CambiarClave() {
  const u = await leerUsuario();
  if (!u) redirect("/ingresar");
  const primera = u.debeCambiarClave;
  return (
    <PantallaIngreso
      antetitulo="Dirección de Capital Humano"
      titulo="Tablero de"
      remate="Capital Humano"
      texto={
        primera ? <p>Hola, {u.nombre}. Antes de seguir, elegí una contraseña que solo sepas vos.</p> : <p>Hola, {u.nombre}. Elegí una contraseña nueva que solo sepas vos.</p>
      }
      rasgos={[
        {
          icono: ShieldCheck,
          texto: primera ? "La contraseña temporal deja de valer en cuanto guardes la nueva" : "Al guardarla se cierran tus sesiones en otras computadoras",
        },
      ]}
      icono={KeyRound}
      tituloTarjeta={primera ? "Elegí tu contraseña" : "Cambiá tu contraseña"}
      bajada={<p>Vas a usarla cada vez que ingreses con {u.usuario}.</p>}
    >
      <FormCambiarClave pedirActual={!primera} />
      {primera ? null : (
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primario hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Volver al tablero sin cambiarla
        </Link>
      )}
    </PantallaIngreso>
  );
}
