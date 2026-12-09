// A dónde volver después de ingresar. El destino viene en la URL: solo se aceptan rutas internas,
// para que nadie arme un enlace de ingreso que termine en otro sitio (estándar DIA 03 §5).

export function destinoSeguro(valor: unknown): string {
  if (typeof valor !== "string" || valor.length > 500) return "/";
  // Una sola barra al principio: «//otro.sitio» y «/\otro.sitio» salen del tablero.
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\\]/.test(valor)) return "/";
  if (valor === "/ingresar" || valor.startsWith("/ingresar?") || valor.startsWith("/api/")) return "/";
  return valor;
}
