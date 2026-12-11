"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { pantallaDeRuta } from "../ayuda";
import { LARGO_MAXIMO_PREGUNTA } from "../limites";
import { ChatMigue } from "./chat-migue";

/**
 * Migue en el tablero (D-017): «explica y consulta».
 *
 * - **Lo primero que ofrece son las preguntas de la pantalla a la vista**, con su respuesta ya
 *   escrita (src/features/migue/ayuda.ts): se contestan acá, sin llamar a nadie. Cambian solas al
 *   navegar.
 * - **«Otra consulta»** va al campo, y esa pregunta sí va al servidor (POST /api/migue/interno): el
 *   modelo con la guía y las herramientas de solo lectura.
 */
export function MigueTablero({ administra }: { administra: boolean }) {
  const ruta = usePathname();
  const pantalla = useMemo(() => pantallaDeRuta(ruta), [ruta]);
  const preguntas = useMemo(
    () => (pantalla.id === "usuarios" && !administra ? [] : pantalla.preguntas),
    [pantalla, administra],
  );
  const cuerpoExtra = useMemo(() => ({ pantalla: pantalla.id }), [pantalla.id]);

  return (
    <ChatMigue
      endpoint="/api/migue/interno"
      clavePosicion="tablero-capital.migue.posicion"
      subtitulo={`Asistente del tablero · ${pantalla.nombre}`}
      bienvenida={
        <p>
          ¡Hola! Soy Migue. Estás en <strong className="font-semibold">{pantalla.nombre}</strong>: estas son las dudas más comunes. También podés preguntarme por las
          cifras de la nómina, las altas y bajas o las auditorías, y en <strong className="font-semibold">Informes</strong> te redacto uno.
        </p>
      }
      sugerencias={preguntas}
      sugerenciasSiempre
      maximo={LARGO_MAXIMO_PREGUNTA}
      cuerpoExtra={cuerpoExtra}
      rutaIngreso="/ingresar"
    />
  );
}
