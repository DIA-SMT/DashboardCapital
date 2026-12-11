import type { NextRequest } from "next/server";
import { leerInforme } from "@/features/informes/consultas";
import { generarPdf } from "@/features/informes/pdf";
import { usuarioDeAccion } from "@/lib/auth/sesion";
import { conBase } from "@/lib/db";
import { log, resumenError } from "@/lib/log";

/** El PDF de un informe (D-017). Con sesión: el proxy redirige sin ella, y acá se vuelve a pedir. */
export async function GET(_pedido: NextRequest, ctx: RouteContext<"/informes/[id]/pdf">) {
  const usuario = await usuarioDeAccion();
  if (!usuario) return new Response("Ingresá al tablero para descargar el informe.", { status: 401, headers: { "Cache-Control": "no-store" } });
  const { id } = await ctx.params;
  const informe = await conBase((q) => leerInforme(q, id));
  if (!informe) return new Response("No existe ese informe.", { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const pdf = await generarPdf(informe);
    const nombre = `informe-capital-humano-${informe.creado_at.toISOString().slice(0, 10)}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    log("informes.pdf_fallo", { error: resumenError(error) });
    return new Response("No se pudo armar el PDF. Probá de nuevo en un rato.", { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
