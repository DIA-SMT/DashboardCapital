/**
 * ¿El pedido viene de una página de este sitio? (estándar DIA 05 §1, como CementerIA
 * src/lib/auth/red.ts). Si el navegador manda `Origin`, su host tiene que ser el nuestro; se
 * compara el host y no el origen completo, porque detrás de nginx Next ve http. Con
 * `Sec-Fetch-Site`, tiene que ser `same-origin`. nginx manda `Host $host`
 * (despliegue/nginx, snippet del proxy). Sin `server-only`: lo usan los tests.
 */
export function envioDelMismoSitio(headers: Headers): boolean {
  const origen = headers.get("origin");
  if (origen) {
    const host = headers.get("host")?.trim();
    if (!host) return false;
    try {
      if (new URL(origen).host !== host) return false;
    } catch {
      return false;
    }
  }
  const sitio = headers.get("sec-fetch-site");
  return sitio === null || sitio === "same-origin" || sitio === "none";
}
