import type { NextConfig } from "next";

/**
 * Encabezados de seguridad (estándar DIA 03 §6). Si el despliegue va detrás de nginx
 * con su propio snippet, se apagan con ENCABEZADOS_SEGURIDAD=nginx.
 */
const ENCABEZADOS_SEGURIDAD = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PGlite trae su propio WASM, exceljs y react-pdf son pesados y mssql carga sus drivers en tiempo de ejecución:
  // que Next no los empaquete.
  serverExternalPackages: ["@electric-sql/pglite", "exceljs", "mssql", "@react-pdf/renderer"],
  experimental: {
    // Un export de Civitas con ~4.500 agentes pesa 1-2 MB; se deja margen.
    serverActions: { bodySizeLimit: "15mb" },
  },
  async headers() {
    if (process.env.ENCABEZADOS_SEGURIDAD === "nginx") return [];
    return [{ source: "/:path*", headers: ENCABEZADOS_SEGURIDAD }];
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
