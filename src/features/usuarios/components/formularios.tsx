"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck, ShieldOff, UserRoundCheck, UserRoundPlus, UserRoundX } from "lucide-react";
import { Aviso, CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO, CLASE_CONTROL } from "@/components/ui";
import { cambiarCuentaAccion, crearCuentaAccion, restablecerCuentaAccion, type EstadoCuenta } from "../actions";

/** La contraseña temporal, una sola vez, con botón para copiarla. */
function Temporal({ estado }: { estado: EstadoCuenta }) {
  const [copiada, setCopiada] = useState(false);
  if (!estado.temporal) return null;
  const copiar = async () => {
    await navigator.clipboard.writeText(estado.temporal ?? "");
    setCopiada(true);
  };
  return (
    <Aviso tipo="exito" titulo={`${estado.mensaje} Contraseña temporal para ${estado.usuario}:`}>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <code className="rounded-lg border border-borde bg-superficie px-3 py-1.5 font-mono text-[15px] font-semibold tracking-wide text-institucional">
          {estado.temporal}
        </code>
        <button type="button" onClick={copiar} className={`${CLASE_BOTON_SECUNDARIO} min-h-9 px-3`}>
          {copiada ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
          {copiada ? "Copiada" : "Copiar"}
        </button>
      </div>
      <p className="pt-2 text-xs">Se muestra solo ahora. Pasásela a la persona por un canal privado: al ingresar, el tablero le pide que elija una propia.</p>
    </Aviso>
  );
}

export function FormNuevaCuenta() {
  const [estado, crear, enviando] = useActionState(crearCuentaAccion, null);
  // Después de crear, el formulario vuelve a quedar vacío.
  const clave = estado?.ok ? estado.usuario : "nueva";
  return (
    <div className="space-y-4">
      {estado ? estado.ok ? <Temporal estado={estado} /> : <Aviso tipo="error">{estado.mensaje}</Aviso> : null}
      <form key={clave} action={crear} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="nueva-usuario" className="block text-sm font-semibold text-institucional">
            Correo
          </label>
          <input
            id="nueva-usuario"
            name="usuario"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            className={CLASE_CONTROL}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="nueva-nombre" className="block text-sm font-semibold text-institucional">
            Nombre y apellido
          </label>
          <input id="nueva-nombre" name="nombre" type="text" autoComplete="off" required maxLength={120} className={CLASE_CONTROL} />
        </div>
        <label className="flex min-h-11 items-center gap-2.5 text-sm text-texto sm:col-span-2">
          <input type="checkbox" name="administra" value="si" className="size-[18px] shrink-0 accent-primario" />
          Puede administrar usuarios (crear cuentas y restablecer contraseñas)
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
            <UserRoundPlus aria-hidden="true" className="size-4" />
            {enviando ? "Creando…" : "Crear cuenta"}
          </button>
        </div>
      </form>
    </div>
  );
}

const BOTON_FILA =
  "inline-flex min-h-9 items-center gap-1.5 rounded-control border border-borde bg-superficie px-2.5 text-xs font-semibold text-institucional hover:bg-superficie-azul hover:text-primario disabled:cursor-not-allowed disabled:opacity-60";

/** Lo que se puede hacer con una cuenta. A la propia no se la puede desactivar ni quitarle la administración. */
export function AccionesCuenta({ id, activo, administra, esPropia }: { id: string; activo: boolean; administra: boolean; esPropia: boolean }) {
  const [restablecida, restablecer, restableciendo] = useActionState(restablecerCuentaAccion, null);
  const [cambio, cambiar, cambiando] = useActionState(cambiarCuentaAccion, null);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {activo ? (
          <details>
            <summary className={`${BOTON_FILA} cursor-pointer list-none`}>
              <KeyRound aria-hidden="true" className="size-3.5" />
              Restablecer contraseña
            </summary>
            <form action={restablecer} className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <input type="hidden" name="id" value={id} />
              <span>Se cierran sus sesiones.</span>
              <button type="submit" disabled={restableciendo} className="min-h-9 rounded-control bg-primario px-2.5 font-semibold text-sobre-solido hover:bg-primario-oscuro">
                {restableciendo ? "Restableciendo…" : "Sí, restablecer"}
              </button>
            </form>
          </details>
        ) : null}
        {esPropia ? null : (
          <>
            <form action={cambiar}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="campo" value="administra" />
              <input type="hidden" name="valor" value={administra ? "no" : "si"} />
              <button type="submit" disabled={cambiando || !activo} className={BOTON_FILA}>
                {administra ? <ShieldOff aria-hidden="true" className="size-3.5" /> : <ShieldCheck aria-hidden="true" className="size-3.5" />}
                {administra ? "Quitar administración" : "Dar administración"}
              </button>
            </form>
            <form action={cambiar}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="campo" value="activo" />
              <input type="hidden" name="valor" value={activo ? "no" : "si"} />
              <button type="submit" disabled={cambiando} className={`${BOTON_FILA} ${activo ? "text-error hover:bg-error-fondo hover:text-error" : ""}`}>
                {activo ? <UserRoundX aria-hidden="true" className="size-3.5" /> : <UserRoundCheck aria-hidden="true" className="size-3.5" />}
                {activo ? "Desactivar" : "Activar"}
              </button>
            </form>
          </>
        )}
      </div>
      {restablecida ? restablecida.ok ? <Temporal estado={restablecida} /> : <Aviso tipo="error">{restablecida.mensaje}</Aviso> : null}
      {cambio && !cambio.ok ? <Aviso tipo="error">{cambio.mensaje}</Aviso> : null}
    </div>
  );
}
