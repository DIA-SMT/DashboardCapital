// El Image de react-pdf no admite texto alternativo: se importa con otro nombre para que la regla de
// accesibilidad de <img> no lo confunda con una imagen de la web.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Circle, Document, Font, Image as ImagenPdf, Page, Polyline, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { bloquesDe, type Trozo } from "@/features/migue/formato";
import { fechaHora } from "@/lib/fechas";
import type { Informe } from "./consultas";
import { dibujo, graficosDe, type Grafico, type Pintura, type Tono } from "./graficos";
import { avisosDe, tablasDe, type Tabla } from "./redactar";

/**
 * El PDF de un informe (D-017), con la banda institucional como los informes de DimTest
 * (src/features/informes/pdf.tsx de DimTest): A4 vertical, el texto de Migue y después las
 * tablas con las cifras.
 */

// Sin cortes de palabras con guion (las reglas por defecto son del inglés).
Font.registerHyphenationCallback((palabra) => [palabra]);

const COLOR = {
  institucional: "#09234c",
  primario: "#0166ff",
  celeste: "#2db0ff",
  amarillo: "#f4dc00",
  texto: "#10284d",
  gris: "#51647c",
  linea: "#d8e4f5",
  fondo: "#f5f8fe",
};

/** La paleta de series del tablero (`--color-serie-n` en globals.css), en el mismo orden. */
const SERIES = ["#a9b6c8", "#0166ff", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const pintura = (p: Pintura) => (typeof p === "number" ? (SERIES[p] ?? SERIES[0]) : p === "fondo" ? "#eef2f8" : p === "grilla" ? "#e6edf7" : "#ffffff");
const TONO: Record<Tono, string> = { texto: COLOR.texto, secundario: COLOR.gris, fuerte: COLOR.institucional };
/** El ancho útil de la hoja: A4 (595 pt) menos los márgenes. */
const ANCHO_GRAFICO = 515;

const e = StyleSheet.create({
  pagina: { paddingTop: 78, paddingBottom: 50, paddingHorizontal: 40, fontFamily: "Helvetica", fontSize: 10, color: COLOR.texto, lineHeight: 1.45 },
  banda: { position: "absolute", top: 0, left: 0, right: 0, height: 56, backgroundColor: COLOR.institucional, flexDirection: "row", alignItems: "center", paddingHorizontal: 40 },
  filete: { position: "absolute", top: 56, left: 0, right: 0, height: 3, flexDirection: "row" },
  tituloBanda: { color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 12, marginLeft: 12 },
  subBanda: { color: "#c9dcf5", fontSize: 8, marginLeft: 12, marginTop: 2 },
  titulo: { fontFamily: "Helvetica-Bold", fontSize: 17, color: COLOR.institucional, marginBottom: 4, lineHeight: 1.2 },
  meta: { fontSize: 8.5, color: COLOR.gris, marginBottom: 14 },
  aviso: { fontSize: 9, color: "#8a4b00", backgroundColor: "#fff4d6", padding: 6, borderRadius: 3, marginBottom: 10 },
  subtitulo: { fontFamily: "Helvetica-Bold", fontSize: 12, color: COLOR.institucional, marginTop: 10, marginBottom: 4 },
  parrafo: { marginBottom: 6 },
  item: { flexDirection: "row", marginBottom: 3 },
  vineta: { width: 12 },
  anexo: { fontFamily: "Helvetica-Bold", fontSize: 13, color: COLOR.institucional, marginTop: 6, marginBottom: 8 },
  tablaTitulo: { fontFamily: "Helvetica-Bold", fontSize: 10, color: COLOR.institucional, marginTop: 10 },
  tablaDetalle: { fontSize: 8, color: COLOR.gris, marginBottom: 3 },
  cabecera: { flexDirection: "row", backgroundColor: COLOR.institucional, color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 8.5 },
  fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: COLOR.linea, fontSize: 8.5 },
  celda: { paddingVertical: 3, paddingHorizontal: 5 },
  pie: { position: "absolute", bottom: 20, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: COLOR.gris },
});

/**
 * Helvetica de los PDF solo tiene los caracteres de Windows-1252: lo demás sale como basura. Se
 * cambia lo conocido (el menos tipográfico) y se saca el resto (emojis, símbolos raros).
 */
export function paraPdf(texto: string): string {
  return texto
    .replace(/[−‒]/g, "-")
    .replace(/[≥]/g, ">=")
    .replace(/[≤]/g, "<=")
    .replace(/[^\n\x20-\x7E\xA0-\xFF‘’“”–—…•·€]/g, "");
}

function logo(): Buffer | null {
  try {
    return fs.readFileSync(path.join(process.cwd(), "public", "marca", "logo-smt-neg.png"));
  } catch {
    return null;
  }
}

function Trozos({ trozos }: { trozos: Trozo[] }) {
  return trozos.map((t, i) => (
    <Text key={i} style={t.tipo === "negrita" ? { fontFamily: "Helvetica-Bold" } : t.tipo === "cursiva" ? { fontFamily: "Helvetica-Oblique" } : {}}>
      {paraPdf(t.texto)}
    </Text>
  ));
}

function Cuerpo({ texto }: { texto: string }) {
  return bloquesDe(texto).map((b, i) => {
    if (b.tipo === "titulo")
      return (
        <Text key={i} style={e.subtitulo} minPresenceAhead={40}>
          <Trozos trozos={b.trozos} />
        </Text>
      );
    if (b.tipo === "lista")
      return (
        <View key={i} style={e.parrafo}>
          {b.items.map((item, j) => (
            <View key={j} style={e.item} wrap={false}>
              <Text style={e.vineta}>{b.ordenada ? `${j + 1}.` : "•"}</Text>
              <Text style={{ flex: 1 }}>
                <Trozos trozos={item} />
              </Text>
            </View>
          ))}
        </View>
      );
    return (
      <Text key={i} style={e.parrafo}>
        {b.lineas.map((linea, j) => (
          <Text key={j}>
            {j > 0 ? "\n" : ""}
            <Trozos trozos={linea} />
          </Text>
        ))}
      </Text>
    );
  });
}

function TablaPdf({ tabla }: { tabla: Tabla }) {
  // La primera columna (la etiqueta) es más ancha que las de números.
  const anchos = tabla.columnas.map((_, i) => (i === 0 ? 3 : 1));
  const total = anchos.reduce((a, b) => a + b, 0);
  const ancho = (i: number) => ({ width: `${(anchos[i] / total) * 100}%` });
  const fila = (f: string[], i: number) => (
    <View key={i} style={[e.fila, i % 2 === 1 ? { backgroundColor: COLOR.fondo } : {}]} wrap={false}>
      {f.map((celda, j) => (
        <Text key={j} style={[e.celda, ancho(j), tabla.columnas[j]?.derecha ? { textAlign: "right" } : {}]}>
          {paraPdf(celda)}
        </Text>
      ))}
    </View>
  );
  // Una tabla corta va entera en una hoja. Una larga se corta entre filas, pero el título
  // nunca queda solo al pie: va con la cabecera y las primeras filas.
  const corta = tabla.filas.length <= 15;
  const juntas = corta ? tabla.filas.length : 3;
  return (
    <View wrap={!corta}>
      <View wrap={false}>
        <Text style={e.tablaTitulo}>{paraPdf(tabla.titulo)}</Text>
        {tabla.detalle ? <Text style={e.tablaDetalle}>{paraPdf(tabla.detalle)}</Text> : null}
        <View style={e.cabecera}>
          {tabla.columnas.map((c, i) => (
            <Text key={i} style={[e.celda, ancho(i), c.derecha ? { textAlign: "right" } : {}]}>
              {paraPdf(c.titulo)}
            </Text>
          ))}
        </View>
        {tabla.filas.slice(0, juntas).map(fila)}
      </View>
      {tabla.filas.slice(juntas).map((f, i) => fila(f, i + juntas))}
    </View>
  );
}

function GraficoPdf({ grafico }: { grafico: Grafico }) {
  const d = dibujo(grafico, ANCHO_GRAFICO);
  return (
    <View wrap={false} style={{ marginBottom: 14 }}>
      <Text style={e.tablaTitulo}>{paraPdf(grafico.titulo)}</Text>
      {grafico.detalle ? <Text style={e.tablaDetalle}>{paraPdf(grafico.detalle)}</Text> : null}
      {d.leyenda.length ? (
        <View style={{ flexDirection: "row", gap: 12, marginBottom: 4 }}>
          {d.leyenda.map((l) => (
            <View key={l.nombre} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ width: 10, height: 3, borderRadius: 1.5, backgroundColor: pintura(l.serie) }} />
              <Text style={{ fontSize: 8.5 }}>
                {paraPdf(l.nombre)}
                {l.total ? <Text style={{ fontFamily: "Helvetica-Bold", color: COLOR.institucional }}>{` ${paraPdf(l.total)}`}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Svg width={d.ancho} height={d.alto} viewBox={`0 0 ${d.ancho} ${d.alto}`} style={{ marginTop: 4 }}>
        {d.formas.map((f, i) => {
          if (f.f === "rect") return <Rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx={Math.min(f.r, f.h / 2)} ry={Math.min(f.r, f.h / 2)} fill={pintura(f.color)} />;
          if (f.f === "linea")
            return <Polyline key={i} points={f.puntos.map(([x, y]) => `${x},${y}`).join(" ")} stroke={pintura(f.color)} strokeWidth={f.grosor} fill="none" strokeLinejoin="round" strokeLinecap="round" />;
          if (f.f === "punto") return <Circle key={i} cx={f.x} cy={f.y} r={f.r} fill={pintura(f.color)} stroke="#ffffff" strokeWidth={1.5} />;
          return (
            <Text key={i} x={f.x} y={f.y} textAnchor={f.ancla} fill={TONO[f.tono]} style={{ fontSize: f.tam, fontFamily: f.negrita ? "Helvetica-Bold" : "Helvetica" }}>
              {paraPdf(f.texto)}
            </Text>
          );
        })}
      </Svg>
    </View>
  );
}

function DocumentoInforme({ informe, imagen, generado }: { informe: Informe; imagen: Buffer | null; generado: Date }) {
  const avisos = avisosDe(informe.datos);
  const graficos = graficosDe(informe.datos);
  return (
    <Document title={`Capital Humano · ${paraPdf(informe.titulo)}`} author="Dirección de Capital Humano" creator="Tablero de Capital Humano" language="es-AR">
      <Page size="A4" style={e.pagina}>
        <View style={e.banda} fixed>
          {imagen ? <ImagenPdf src={imagen} style={{ height: 28, width: 86, objectFit: "contain" }} /> : null}
          <View>
            <Text style={e.tituloBanda}>Tablero de Capital Humano · Informe</Text>
            <Text style={e.subBanda}>Municipalidad de San Miguel de Tucumán · Dirección de Capital Humano</Text>
          </View>
        </View>
        <View style={e.filete} fixed>
          <View style={{ flex: 46, backgroundColor: COLOR.primario }} />
          <View style={{ flex: 32, backgroundColor: COLOR.celeste }} />
          <View style={{ flex: 22, backgroundColor: COLOR.amarillo }} />
        </View>
        <View style={e.pie} fixed>
          <Text>Redactado por Migue, el asistente con IA, con las cifras del tablero. Desarrollado por la Dirección de Inteligencia Artificial.</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>

        <Text style={e.titulo}>{paraPdf(informe.titulo)}</Text>
        <Text style={e.meta}>
          {paraPdf(`Generado el ${fechaHora(informe.creado_at)} por ${informe.autor}${informe.modelo ? "" : " (sin el asistente de redacción)"}. PDF del ${fechaHora(generado)}.`)}
        </Text>
        {avisos.map((a) => (
          <Text key={a} style={e.aviso}>
            {paraPdf(a)}
          </Text>
        ))}
        <Cuerpo texto={informe.texto} />

        {graficos.length ? (
          <>
            <Text style={e.anexo} break>
              Los gráficos
            </Text>
            {graficos.map((g) => (
              <GraficoPdf key={g.titulo} grafico={g} />
            ))}
          </>
        ) : null}

        <Text style={e.anexo} break>
          Las cifras
        </Text>
        {tablasDe(informe.datos).map((t) => (
          <TablaPdf key={t.titulo} tabla={t} />
        ))}
      </Page>
    </Document>
  );
}

export function generarPdf(informe: Informe, generado = new Date()): Promise<Buffer> {
  return renderToBuffer(<DocumentoInforme informe={informe} imagen={logo()} generado={generado} />);
}
