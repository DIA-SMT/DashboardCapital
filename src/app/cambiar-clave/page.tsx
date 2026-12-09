import { redirect } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { PantallaIngreso } from "@/components/ingreso";
import { FormCambiarClave } from "@/features/acceso/components/formularios";
import { leerUsuario } from "@/lib/auth/sesion";

export const metadata = { title: "Elegí tu contraseña" };

/** Después de ingresar con la contraseña temporal, cada persona elige la suya (D-012). */
export default async function CambiarClave() {
  const u = await leerUsuario();
  if (!u) redirect("/ingresar");
  return (
    <PantallaIngreso
      antetitulo="Dirección de Capital Humano"
      titulo="Tablero de"
      remate="Capital Humano"
      texto={<p>Hola, {u.nombre}. Antes de seguir, elegí una contraseña que solo sepas vos.</p>}
      rasgos={[{ icono: ShieldCheck, texto: "La contraseña temporal deja de valer en cuanto guardes la nueva" }]}
      icono={KeyRound}
      tituloTarjeta="Elegí tu contraseña"
      bajada={<p>Vas a usarla cada vez que ingreses con {u.usuario}.</p>}
    >
      <FormCambiarClave />
    </PantallaIngreso>
  );
}
