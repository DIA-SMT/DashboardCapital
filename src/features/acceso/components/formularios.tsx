"use client";

import { useActionState, type ReactNode } from "react";
import { KeyRound, LogIn } from "lucide-react";
import { Aviso, CLASE_BOTON_PRIMARIO, CLASE_CONTROL } from "@/components/ui";
import { cambiarClaveAccion, ingresarAccion, type EstadoAcceso } from "../actions";

function Campo({ id, etiqueta, error, ayuda, children }: { id: string; etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-institucional">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error ? (
        <p id={`${id}-ayuda`} className="text-xs text-texto-secundario">
          {ayuda}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const describir = (id: string, error?: string, ayuda?: string) => (error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined);

export function FormIngreso({ destino, motivo }: { destino?: string; motivo?: string }) {
  const [estado, ingresar, enviando] = useActionState<EstadoAcceso | null, FormData>(ingresarAccion, null);
  const e = estado?.errores ?? {};
  return (
    <form action={ingresar} className="space-y-4" noValidate>
      {estado?.error ? (
        <Aviso tipo="error">{estado.error}</Aviso>
      ) : motivo === "vencida" ? (
        <Aviso tipo="info">Se venció tu sesión. Ingresá de nuevo.</Aviso>
      ) : null}
      <input type="hidden" name="destino" value={destino ?? ""} />
      <Campo id="usuario" etiqueta="Correo" error={e.usuario}>
        <input
          id="usuario"
          name="usuario"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={estado?.usuario ?? ""}
          aria-invalid={e.usuario ? true : undefined}
          aria-describedby={describir("usuario", e.usuario)}
          className={CLASE_CONTROL}
        />
      </Campo>
      <Campo id="clave" etiqueta="Contraseña" error={e.clave}>
        <input
          id="clave"
          name="clave"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={e.clave ? true : undefined}
          aria-describedby={describir("clave", e.clave)}
          className={CLASE_CONTROL}
        />
      </Campo>
      <button type="submit" disabled={enviando} className={`${CLASE_BOTON_PRIMARIO} w-full`}>
        <LogIn aria-hidden="true" className="size-4" />
        {enviando ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}

export function FormCambiarClave({ pedirActual = false }: { pedirActual?: boolean }) {
  const [estado, cambiar, enviando] = useActionState<EstadoAcceso | null, FormData>(cambiarClaveAccion, null);
  const e = estado?.errores ?? {};
  const ayuda = "Al menos 6 caracteres.";
  return (
    <form action={cambiar} className="space-y-4" noValidate>
      {estado?.error ? <Aviso tipo="error">{estado.error}</Aviso> : null}
      {pedirActual ? (
        <Campo id="actual" etiqueta="Contraseña actual" error={e.actual}>
          <input
            id="actual"
            name="actual"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={e.actual ? true : undefined}
            aria-describedby={describir("actual", e.actual)}
            className={CLASE_CONTROL}
          />
        </Campo>
      ) : null}
      <Campo id="nueva" etiqueta="Contraseña nueva" error={e.nueva} ayuda={ayuda}>
        <input
          id="nueva"
          name="nueva"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          aria-invalid={e.nueva ? true : undefined}
          aria-describedby={describir("nueva", e.nueva, ayuda)}
          className={CLASE_CONTROL}
        />
      </Campo>
      <Campo id="repetida" etiqueta="Repetila" error={e.repetida}>
        <input
          id="repetida"
          name="repetida"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={e.repetida ? true : undefined}
          aria-describedby={describir("repetida", e.repetida)}
          className={CLASE_CONTROL}
        />
      </Campo>
      <button type="submit" disabled={enviando} className={`${CLASE_BOTON_PRIMARIO} w-full`}>
        <KeyRound aria-hidden="true" className="size-4" />
        {enviando ? "Guardando…" : "Guardar contraseña"}
      </button>
    </form>
  );
}
