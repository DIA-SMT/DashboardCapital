"use server";

import { redirect } from "next/navigation";
import { tieneDatoPersonal } from "@/features/migue/limites";
import { conexionModelo, dependenciasTope, registrar, reportarAlTablero } from "@/features/migue/servidor";
import { serviciosDeLaApp } from "@/features/migue/datos";
import { contarConsulta } from "@/features/migue/tope";
import { usuarioDeAccion } from "@/lib/auth/sesion";
import { conBase } from "@/lib/db";
import { log, resumenError } from "@/lib/log";
import { leerAlcance, tituloDe } from "./alcance";
import { guardarInforme } from "./consultas";
import { herramientasDe, redactar, reunirDatos } from "./redactar";

export interface EstadoInforme {
  error: string;
}

/**
 * Genera un informe (D-017): reúne las cifras, Migue redacta el texto (o se arma sin modelo si no
 * hay clave, falla o se pasó el tope), se guarda y se abre. Cuenta como una consulta al modelo para
 * el tope y queda en consultas_migue.
 */
export async function generarInformeAccion(_: EstadoInforme | null, form: FormData): Promise<EstadoInforme> {
  const usuario = await usuarioDeAccion();
  if (!usuario) redirect("/ingresar");
  const leido = leerAlcance(form);
  if (!leido.ok) return { error: leido.error };
  const alcance = leido.alcance;
  if (tieneDatoPersonal(alcance.indicaciones)) {
    return { error: "No escribas DNI, CUIL, teléfonos ni correos en las indicaciones: el informe es de cifras de la nómina, sin datos de cada agente." };
  }

  const empezo = new Date();
  const titulo = tituloDe(alcance);
  const registro = { canal: "informe" as const, usuarioId: usuario.id, pantalla: "informes", pregunta: [titulo, alcance.indicaciones].filter(Boolean).join(". ") };
  let id: string;
  try {
    const datos = await reunirDatos(serviciosDeLaApp, alcance);
    const conexion = conexionModelo();
    const tope = conexion.clave ? await contarConsulta(dependenciasTope(), usuario.id) : { permitido: false };
    const r = await redactar(tope.permitido ? conexion : null, alcance, datos);
    id = await conBase((q) => guardarInforme(q, { usuarioId: usuario.id, titulo, alcance, texto: r.texto, datos, modelo: r.modelo }));
    await registrar({
      ...registro,
      resultado: r.conModelo ? "respondida" : conexion.clave && !tope.permitido ? "tope" : "fallback",
      herramientas: herramientasDe(datos),
      duracionMs: Date.now() - empezo.getTime(),
      modelo: r.modelo,
      tokensEntrada: r.tokensEntrada,
      tokensSalida: r.tokensSalida,
      respuesta: r.texto,
    });
    reportarAlTablero(true, empezo);
    log("migue.informe", { tema: alcance.tema, con_modelo: r.conModelo, ms: Date.now() - empezo.getTime() });
  } catch (error) {
    log("migue.informe_fallo", { error: resumenError(error) });
    await registrar({ ...registro, resultado: "error", duracionMs: Date.now() - empezo.getTime(), respuesta: "" });
    reportarAlTablero(false, empezo);
    return { error: "No pude generar el informe. Probá de nuevo en un rato." };
  }
  redirect(`/informes/${id}`);
}
