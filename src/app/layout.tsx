import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/outfit";
import "./globals.css";
import { temaElegido } from "@/lib/tema";

export const metadata: Metadata = {
  title: { default: "Tablero de Capital Humano", template: "%s · Capital Humano" },
  description: "Indicadores de la Dirección de Capital Humano de la Municipalidad de San Miguel de Tucumán.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0166ff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" data-tema={await temaElegido()}>
      <body className="min-h-dvh font-sans antialiased">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-superficie focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-elevada"
        >
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
