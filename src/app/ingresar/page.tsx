import { redirect } from "next/navigation";
import { ChartLine, LockKeyhole, UsersRound, ArrowRightLeft } from "lucide-react";
import { PantallaIngreso } from "@/components/ingreso";
import { destinoSeguro } from "@/domain/destino";
import { FormIngreso } from "@/features/acceso/components/formularios";
import { leerUsuario } from "@/lib/auth/sesion";

export const metadata = { title: "Ingresar" };

/** Ingreso con usuario y contraseña propios (D-012). */
export default async function Ingresar({ searchParams }: { searchParams: Promise<{ destino?: string; motivo?: string }> }) {
  const { destino, motivo } = await searchParams;
  const u = await leerUsuario();
  if (u) redirect(u.debeCambiarClave ? "/cambiar-clave" : destinoSeguro(destino));
  return (
    <PantallaIngreso
      antetitulo="Dirección de Capital Humano"
      titulo="Tablero de"
      remate="Capital Humano"
      texto={<p>Los indicadores de la nómina municipal, al día con Civitas.</p>}
      rasgos={[
        { icono: UsersRound, texto: "Dotación por secretaría, convenio y repartición" },
        { icono: ArrowRightLeft, texto: "Altas y bajas de los últimos tres años" },
        { icono: ChartLine, texto: "Evolución de la nómina corte a corte" },
      ]}
      icono={LockKeyhole}
      tituloTarjeta="Ingresá al tablero"
      bajada={<p>Con el correo y la contraseña que te dio la DIA.</p>}
    >
      <FormIngreso destino={destino ? destinoSeguro(destino) : undefined} motivo={motivo} />
    </PantallaIngreso>
  );
}
