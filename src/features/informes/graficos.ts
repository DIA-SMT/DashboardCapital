import { decimal, numero } from "@/lib/formato";
import { mesAnio } from "@/lib/fechas";
import type { DatosInforme } from "./redactar";

/**
 * Los gráficos de un informe (D-017). Salen de las mismas cifras que las tablas, nunca del texto
 * del modelo, y se eligen acá según lo que haya: no los decide Migue.
 *
 * Cada gráfico es una descripción sin dibujo. La página lo dibuja con los gráficos del tablero
 * (Ranking, Lineas, Columnas) y el PDF con `dibujo()`, que da las formas en puntos. Los colores
 * son el número de serie de la paleta (`--color-serie-n`), en el mismo orden que el tablero:
 * altas y lo de la nómina en la serie 1, bajas en la 2.
 */

export interface Fila {
  etiqueta: string;
  valor: number;
  /** El valor escrito al lado de la barra («2.770 · 61,1 %», «14,0 %»). */
  texto: string;
}

export interface SerieGrafico {
  nombre: string;
  serie: number;
  /** Fechas AAAA-MM-DD (los meses, con día 01). */
  puntos: { fecha: string; valor: number }[];
  /** Para la leyenda: el total del período, si tiene sentido. */
  total?: string;
}

export type Grafico =
  | { tipo: "barras"; titulo: string; detalle?: string; serie: number; filas: Fila[]; resto?: string }
  | { tipo: "lineas"; titulo: string; detalle?: string; series: SerieGrafico[]; formato: "numero" | "porcentaje"; desdeCero: boolean; mensual: boolean }
  | { tipo: "columnas"; titulo: string; detalle?: string; serie: number; filas: Fila[]; eje?: string };

type Datos = Record<string, unknown>;
const lista = (x: unknown): Datos[] => (Array.isArray(x) ? (x as Datos[]) : []);
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const txt = (x: unknown) => (x === null || x === undefined ? "" : String(x));
const pct = (x: unknown) => `${decimal(num(x))} %`;
const ok = (x: Datos | undefined): x is Datos => !!x && typeof x.error !== "string";
/** «2025-12» → «2025-12-01»; una fecha queda igual. */
const dia = (x: unknown) => (/^\d{4}-\d{2}$/.test(txt(x)) ? `${txt(x)}-01` : txt(x).slice(0, 10));

/** Hasta `maximo` barras; lo que sobra se cuenta en una línea aparte. */
function barras(titulo: string, x: unknown, serie: number, unidad: string, maximo = 8, detalle?: string): Grafico | null {
  const todas = lista(x).filter((d) => num(d.cantidad) > 0);
  if (todas.length < 2) return null;
  const filas = todas.slice(0, maximo).map((d) => ({ etiqueta: txt(d.etiqueta), valor: num(d.cantidad), texto: `${numero(num(d.cantidad))} · ${pct(d.porcentaje)}` }));
  const sobran = todas.slice(maximo);
  const resto = sobran.length ? `Y ${sobran.length === 1 ? "1 más" : `${sobran.length} más`}, con ${numero(sobran.reduce((s, d) => s + num(d.cantidad), 0))} ${unidad} (en la tabla).` : undefined;
  return { tipo: "barras", titulo, detalle, serie, filas, resto };
}

/** Los gráficos del informe, a partir de las cifras. Pura. */
export function graficosDe(d: DatosInforme): Grafico[] {
  const g: (Grafico | null)[] = [];
  const nom = d.nomina;
  if (ok(nom)) {
    g.push(barras("Agentes por convenio", nom.porConvenio, 1, "agentes", 8, `Corte del ${txt(nom.corte)}`));
    g.push(barras("Agentes por secretaría", nom.porSecretaria, 1, "agentes", 8, `Corte del ${txt(nom.corte)}`));
    const edad = lista(nom.porEdad).filter((x) => txt(x.etiqueta) !== "Sin dato");
    if (edad.length > 1) {
      g.push({
        tipo: "columnas",
        titulo: "Agentes por edad",
        detalle: `Corte del ${txt(nom.corte)}`,
        serie: 1,
        filas: edad.map((x) => ({ etiqueta: txt(x.etiqueta), valor: num(x.cantidad), texto: numero(num(x.cantidad)) })),
        eje: "Edad en años",
      });
    }
  }
  const evo = d.evolucion;
  if (ok(evo)) {
    const puntos = lista(evo.puntos).map((p) => ({ fecha: dia(p.fecha), valor: num(p.total) }));
    if (puntos.length > 1) {
      g.push({ tipo: "lineas", titulo: "Evolución de la dotación", detalle: "Agentes en cada corte", series: [{ nombre: "Agentes", serie: 1, puntos }], formato: "numero", desdeCero: false, mensual: false });
    }
  }
  const mov = d.altasYBajas;
  if (ok(mov)) {
    const meses = lista(mov.porMes);
    if (meses.length > 1) {
      g.push({
        tipo: "lineas",
        titulo: "Altas y bajas por mes",
        detalle: txt(mov.periodo),
        series: [
          { nombre: "Altas", serie: 1, puntos: meses.map((m) => ({ fecha: dia(m.mes), valor: num(m.altas) })), total: numero(num(mov.altas)) },
          { nombre: "Bajas", serie: 2, puntos: meses.map((m) => ({ fecha: dia(m.mes), valor: num(m.bajas) })), total: numero(num(mov.bajas)) },
        ],
        formato: "numero",
        desdeCero: true,
        mensual: true,
      });
    }
    g.push(barras("Motivo de la baja", mov.motivosBaja, 2, "bajas", 8, txt(mov.periodo)));
  }
  const aud = d.auditorias;
  if (ok(aud)) {
    const meses = lista(aud.porMes);
    if (meses.length > 1) {
      g.push({
        tipo: "lineas",
        titulo: "Ausentismo por mes",
        detalle: `Ausentes sobre auditados en los controles, ${txt(aud.periodo)}`,
        series: [{ nombre: "Ausentismo", serie: 1, puntos: meses.map((m) => ({ fecha: dia(m.mes), valor: num(m.ausentismo) })) }],
        formato: "porcentaje",
        desdeCero: true,
        mensual: true,
      });
    }
    const porSecretaria = lista(aud.porSecretaria).filter((x) => num(x.auditados) > 0);
    if (porSecretaria.length > 1) {
      const orden = [...porSecretaria].sort((a, b) => num(b.ausentismo) - num(a.ausentismo));
      g.push({
        tipo: "barras",
        titulo: "Ausentismo por secretaría",
        detalle: `Ausentes sobre auditados, ${txt(aud.periodo)}`,
        serie: 1,
        filas: orden.slice(0, 8).map((x) => ({ etiqueta: txt(x.etiqueta), valor: num(x.ausentismo), texto: `${pct(x.ausentismo)} de ${numero(num(x.auditados))}` })),
        resto: orden.length > 8 ? `Y ${orden.length - 8} más (en la tabla).` : undefined,
      });
    }
  }
  return g.filter((x): x is Grafico => x !== null);
}

/** Cómo se escribe un valor de una serie. */
export const escribir = (formato: "numero" | "porcentaje", v: number) => (formato === "porcentaje" ? `${decimal(v)} %` : numero(v));

// ── El dibujo, para el PDF ─────────────────────────────────────────────

/** Un color: el número de serie (0 = «resto») o un tono de la interfaz. */
export type Pintura = number | "fondo" | "grilla" | "superficie";
export type Tono = "texto" | "secundario" | "fuerte";

export type Forma =
  | { f: "rect"; x: number; y: number; w: number; h: number; r: number; color: Pintura }
  | { f: "linea"; puntos: [number, number][]; color: Pintura; grosor: number }
  | { f: "punto"; x: number; y: number; r: number; color: Pintura }
  | { f: "texto"; x: number; y: number; texto: string; tam: number; ancla: "start" | "middle" | "end"; tono: Tono; negrita?: boolean };

export interface Dibujo {
  ancho: number;
  alto: number;
  formas: Forma[];
  /** Solo con más de una serie: el título ya nombra la única. */
  leyenda: { nombre: string; serie: number; total?: string }[];
}

/** Ancho aproximado de un texto en Helvetica, para no pisar ni salirse. */
export const anchoTexto = (texto: string, tam: number) => texto.length * tam * 0.56;

function recortarA(texto: string, tam: number, ancho: number): string {
  if (anchoTexto(texto, tam) <= ancho) return texto;
  const caben = Math.max(4, Math.floor(ancho / (tam * 0.56)) - 1);
  return `${texto.slice(0, caben).trimEnd()}…`;
}

/** Escala «linda» para el eje Y: 0 y 4 o 5 marcas redondas (como en el tablero). */
export function marcasEje(max: number, enteros: boolean): number[] {
  if (max <= 0) return [0, 1];
  const paso0 = max / 4;
  const potencia = 10 ** Math.floor(Math.log10(paso0));
  const redondo = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= paso0) ?? 10 * potencia;
  const paso = enteros ? Math.max(1, Math.round(redondo)) : redondo;
  const marcas: number[] = [];
  for (let k = 0; k * paso <= max + paso * 0.001; k++) marcas.push(Number((k * paso).toFixed(6)));
  if (marcas[marcas.length - 1] < max) marcas.push(Number((marcas.length * paso).toFixed(6)));
  return marcas;
}

/** Las formas de un gráfico, en puntos, para un ancho dado. Pura. */
export function dibujo(g: Grafico, ancho: number): Dibujo {
  if (g.tipo === "barras") return dibujoBarras(g, ancho);
  if (g.tipo === "columnas") return dibujoColumnas(g, ancho);
  return dibujoLineas(g, ancho);
}

function dibujoBarras(g: Extract<Grafico, { tipo: "barras" }>, ancho: number): Dibujo {
  const formas: Forma[] = [];
  const alto = 25;
  const max = Math.max(...g.filas.map((f) => f.valor), 1);
  g.filas.forEach((f, i) => {
    const y = i * alto;
    const anchoValor = anchoTexto(f.texto, 8.5) + 8;
    formas.push({ f: "texto", x: 0, y: y + 9, texto: recortarA(f.etiqueta, 8.5, ancho - anchoValor), tam: 8.5, ancla: "start", tono: "texto" });
    formas.push({ f: "texto", x: ancho, y: y + 9, texto: f.texto, tam: 8.5, ancla: "end", tono: "fuerte", negrita: true });
    formas.push({ f: "rect", x: 0, y: y + 13, w: ancho, h: 6, r: 3, color: "fondo" });
    formas.push({ f: "rect", x: 0, y: y + 13, w: Math.max((f.valor / max) * ancho, 3), h: 6, r: 3, color: g.serie });
  });
  let total = g.filas.length * alto;
  if (g.resto) {
    formas.push({ f: "texto", x: 0, y: total + 8, texto: g.resto, tam: 8, ancla: "start", tono: "secundario" });
    total += 14;
  }
  return { ancho, alto: total, formas, leyenda: [] };
}

function dibujoColumnas(g: Extract<Grafico, { tipo: "columnas" }>, ancho: number): Dibujo {
  const formas: Forma[] = [];
  const [alto, arriba, abajo] = [150, 14, g.eje ? 30 : 18];
  const base = alto - abajo;
  const max = Math.max(...g.filas.map((f) => f.valor), 1);
  const paso = ancho / g.filas.length;
  const barra = Math.min(34, paso * 0.6);
  formas.push({ f: "linea", puntos: [[0, base], [ancho, base]], color: "grilla", grosor: 1 });
  g.filas.forEach((f, i) => {
    const cx = paso * (i + 0.5);
    const h = Math.max((f.valor / max) * (base - arriba), f.valor > 0 ? 2 : 0);
    formas.push({ f: "rect", x: cx - barra / 2, y: base - h, w: barra, h, r: 3, color: g.serie });
    formas.push({ f: "texto", x: cx, y: base - h - 4, texto: f.texto, tam: 8, ancla: "middle", tono: "fuerte", negrita: true });
    formas.push({ f: "texto", x: cx, y: base + 11, texto: recortarA(f.etiqueta, 7.5, paso - 2), tam: 7.5, ancla: "middle", tono: "secundario" });
  });
  if (g.eje) formas.push({ f: "texto", x: ancho / 2, y: alto - 3, texto: g.eje, tam: 7.5, ancla: "middle", tono: "secundario" });
  return { ancho, alto, formas, leyenda: [] };
}

function dibujoLineas(g: Extract<Grafico, { tipo: "lineas" }>, ancho: number): Dibujo {
  const formas: Forma[] = [];
  const [alto, izq, der, arriba, abajo] = [170, 44, 30, 14, 20];
  const valores = g.series.flatMap((s) => s.puntos.map((p) => p.valor));
  const fechas = [...new Set(g.series.flatMap((s) => s.puntos.map((p) => p.fecha)))].sort();
  const marcas = marcasEje(Math.max(...valores, 0), g.formato === "numero");
  const minimo = Math.min(...valores);
  const piso = g.desdeCero ? 0 : (marcas.filter((m) => m <= minimo).at(-1) ?? 0);
  const techo = marcas[marcas.length - 1];
  const t0 = Date.parse(fechas[0]);
  const t1 = Date.parse(fechas[fechas.length - 1]);
  const x = (f: string) => izq + (t1 === t0 ? (ancho - izq - der) / 2 : ((Date.parse(f) - t0) / (t1 - t0)) * (ancho - izq - der));
  const y = (v: number) => arriba + (1 - (v - piso) / (techo - piso || 1)) * (alto - arriba - abajo);
  const eje = (v: number) => (g.formato === "porcentaje" ? `${decimal(v)} %` : v >= 10_000 ? `${numero(Math.round(v / 1000))} mil` : numero(v));

  for (const m of marcas.filter((m) => m >= piso)) {
    formas.push({ f: "linea", puntos: [[izq, y(m)], [ancho - der, y(m)]], color: "grilla", grosor: 0.75 });
    formas.push({ f: "texto", x: izq - 6, y: y(m) + 3, texto: eje(m), tam: 7.5, ancla: "end", tono: "secundario" });
  }
  // Hasta 6 rótulos de fecha, repartidos parejo entre los puntos.
  const n = Math.min(6, fechas.length);
  const indices = [...new Set(Array.from({ length: n }, (_, k) => Math.round(n === 1 ? 0 : (k * (fechas.length - 1)) / (n - 1))))];
  for (const i of indices) formas.push({ f: "texto", x: x(fechas[i]), y: alto - 5, texto: mesAnio(fechas[i]), tam: 7.5, ancla: "middle", tono: "secundario" });

  for (const s of g.series) {
    const pts = [...s.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha));
    formas.push({ f: "linea", puntos: pts.map((p) => [x(p.fecha), y(p.valor)]), color: s.serie, grosor: 1.75 });
    const ultimo = pts[pts.length - 1];
    if (ultimo) {
      formas.push({ f: "punto", x: x(ultimo.fecha), y: y(ultimo.valor), r: 3, color: s.serie });
      // Solo el último valor, escrito: los demás están en la tabla.
      formas.push({ f: "texto", x: x(ultimo.fecha) + 5, y: y(ultimo.valor) + 3, texto: escribir(g.formato, ultimo.valor), tam: 7.5, ancla: "start", tono: "fuerte", negrita: true });
    }
  }
  return { ancho, alto, formas, leyenda: g.series.length > 1 ? g.series.map((s) => ({ nombre: s.nombre, serie: s.serie, total: s.total })) : [] };
}
