import type { Metadata } from "next";
import { CONTENEDOR, EncabezadoPagina, Panel, TituloSeccion } from "@/components/ui";
import { listarCuentas } from "@/features/acceso/cuentas";
import { AccionesCuenta, FormNuevaCuenta } from "@/features/usuarios/components/formularios";
import { exigirAdministrador } from "@/lib/auth/sesion";
import { baseDirecta } from "@/lib/db";
import { fechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Usuarios" };

const ETIQUETA = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold";

/** Cuentas del tablero (D-012, D-014). Solo la ven quienes administran. */
export default async function PaginaUsuarios() {
  const yo = await exigirAdministrador();
  const cuentas = await listarCuentas(await baseDirecta());

  return (
    <div className={`${CONTENEDOR} space-y-8 pt-8`}>
      <EncabezadoPagina
        antetitulo="Usuarios"
        titulo="Usuarios del tablero"
        descripcion="Cada persona entra con su correo. Al crear una cuenta o restablecer una contraseña, el tablero muestra una contraseña temporal una sola vez; al ingresar con ella, la persona elige una propia."
      />

      <Panel titulo="Nueva cuenta" detalle="Para alguien de Capital Humano o de la DIA">
        <FormNuevaCuenta />
      </Panel>

      <section aria-labelledby="titulo-cuentas" className="space-y-4">
        <TituloSeccion id="titulo-cuentas">Cuentas</TituloSeccion>
        <ul className="divide-y divide-borde rounded-tarjeta border border-borde bg-superficie shadow-tarjeta">
          {cuentas.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <strong className={c.activo ? "text-institucional" : "text-texto-secundario line-through"}>{c.nombre}</strong>
                  {c.id === yo.id ? <span className={`${ETIQUETA} bg-superficie-azul text-primario`}>Vos</span> : null}
                  {c.administra ? <span className={`${ETIQUETA} bg-info-fondo text-info`}>Administra</span> : null}
                  {!c.activo ? (
                    <span className={`${ETIQUETA} bg-error-fondo text-error`}>Desactivada</span>
                  ) : c.debe_cambiar_clave ? (
                    <span className={`${ETIQUETA} bg-advertencia-fondo text-advertencia`}>Con contraseña temporal</span>
                  ) : null}
                </p>
                <p className="truncate text-sm text-texto-secundario">{c.usuario}</p>
                <p className="text-xs text-texto-secundario">Último ingreso: {c.ultimo_ingreso_at ? fechaHora(c.ultimo_ingreso_at) : "nunca"}</p>
              </div>
              <div className="sm:max-w-[60%]">
                <AccionesCuenta id={c.id} activo={c.activo} administra={c.administra} esPropia={c.id === yo.id} />
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm text-texto-secundario">
          Desactivar o restablecer cierra las sesiones abiertas de esa cuenta. Después de 5 intentos fallidos, una cuenta queda bloqueada 15 minutos.
        </p>
      </section>
    </div>
  );
}
