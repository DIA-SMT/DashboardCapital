import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, firmarSesion, opcionesCookie, verificarSesion } from "@/lib/auth/tokens";

/**
 * El proxy NO es la barrera: cada página y acción vuelve a pedir la sesión (exigirUsuario). Hace
 * dos cosas:
 *  1. Manda al ingreso a quien llega sin sesión, con la página a la que iba.
 *  2. Renueva la sesión mientras se usa: vence a los 60 minutos sin actividad y a las 10 horas del
 *     ingreso (estándar DIA 03 §3).
 */
export async function proxy(pedido: NextRequest) {
  const token = pedido.cookies.get(COOKIE_SESION)?.value;
  const datos = await verificarSesion(token);
  if (!datos) {
    // Lo que pide el chat de Migue espera JSON: sin sesión, 401 (el chat ofrece volver a ingresar).
    if (pedido.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sin sesión" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    const url = pedido.nextUrl.clone();
    const destino = pedido.nextUrl.pathname + pedido.nextUrl.search;
    url.pathname = "/ingresar";
    url.search = "";
    if (destino !== "/") url.searchParams.set("destino", destino);
    if (token) url.searchParams.set("motivo", "vencida");
    return NextResponse.redirect(url);
  }
  const respuesta = NextResponse.next();
  const ahora = Math.floor(Date.now() / 1000);
  // Renovar si pasaron más de 5 minutos desde la última firma.
  if (datos.iat && ahora - datos.iat > 300) {
    respuesta.cookies.set(COOKIE_SESION, await firmarSesion({ sub: datos.sub, sv: datos.sv, inicio: datos.inicio }), opcionesCookie());
  }
  return respuesta;
}

export const config = {
  // Todo menos el ingreso, la ruta del cron (tiene su propio secreto) y los archivos estáticos.
  matcher: ["/((?!ingresar|api/cron|_next/static|_next/image|marca/|icon\\.png|favicon\\.ico).*)"],
};
