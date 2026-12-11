import type { ReactNode } from "react";
import { mesAnio, fecha as formatoFecha } from "@/lib/fechas";
import { decimal, numero, porcentaje } from "@/lib/formato";

// Gráficos sin librería (D-005): HTML y SVG renderizados en el servidor. Reglas de la guía de
// visualización: marcas finas con punta redondeada, grilla tenue, color por categoría en orden
// fijo, textos siempre en color de texto, leyenda con valores y una tabla para cada serie.
// La paleta tiene tonos claros por debajo de 3:1 contra el blanco, por eso los valores van
// siempre escritos al lado de la marca o en la leyenda.

/** Color de la categoría n (1 a 8) de la paleta; 0 = «resto». */
export const colorSerie = (n: number) => (n >= 1 && n <= 8 ? `var(--color-serie-${n})` : "var(--color-serie-resto)");

const pct = (parte: number, total: number) => `${decimal(porcentaje(parte, total))} %`;

// ---------------------------------------------------------------------------
// Ranking: barras horizontales con nombre, cantidad y porcentaje
// ---------------------------------------------------------------------------

export interface Dato {
  etiqueta: string;
  cantidad: number;
}

export function Ranking({
  datos,
  total,
  limite = 10,
  nombre = (s) => s,
  color = colorSerie(1),
  vacio = "Sin datos para este filtro.",
  enlace,
  unidad = "agentes",
  valor,
}: {
  datos: Dato[];
  total: number;
  limite?: number;
  nombre?: (s: string) => string;
  color?: string;
  vacio?: string;
  enlace?: (d: Dato) => string | null;
  /** Qué se cuenta, para el «ver las restantes». */
  unidad?: string;
  /** Otro valor escrito en lugar de «cantidad y porcentaje» (por ejemplo, una tasa). */
  valor?: (d: Dato) => string;
}) {
  if (!datos.length) return <p className="text-sm text-texto-secundario">{vacio}</p>;
  const max = Math.max(...datos.map((d) => d.cantidad), 1);
  const fila = (d: Dato) => {
    const href = enlace?.(d);
    const etiqueta = nombre(d.etiqueta);
    return (
      <li key={d.etiqueta} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-1" title={valor ? `${etiqueta}: ${valor(d)}` : `${etiqueta}: ${numero(d.cantidad)} (${pct(d.cantidad, total)})`}>
        <span className="truncate text-[13.5px] text-texto">
          {href ? (
            <a href={href} className="hover:text-primario hover:underline">
              {etiqueta}
            </a>
          ) : (
            etiqueta
          )}
        </span>
        <span className="text-right text-[13px] whitespace-nowrap tabular-nums">
          {valor ? (
            <strong className="font-semibold text-institucional">{valor(d)}</strong>
          ) : (
            <>
              <strong className="font-semibold text-institucional">{numero(d.cantidad)}</strong>
              <span className="ml-1.5 inline-block w-[3.6rem] text-texto-secundario">{pct(d.cantidad, total)}</span>
            </>
          )}
        </span>
        <span aria-hidden="true" className="col-span-2 h-2 rounded-full bg-neutro-fondo">
          <span className="block h-2 rounded-full transition-opacity group-hover:opacity-80" style={{ width: `${Math.max((d.cantidad / max) * 100, 0.8)}%`, background: color }} />
        </span>
      </li>
    );
  };
  const visibles = datos.slice(0, limite);
  const resto = datos.slice(limite);
  return (
    <div>
      <ol className="space-y-1.5">{visibles.map(fila)}</ol>
      {resto.length ? (
        <details className="mt-2 group/resto">
          <summary className="cursor-pointer rounded-control py-1.5 text-[13px] font-semibold text-primario hover:underline">
            Ver {resto.length === 1 ? "1 más" : `las ${resto.length} restantes`} ({numero(resto.reduce((s, d) => s + d.cantidad, 0))} {unidad})
          </summary>
          <ol className="mt-1.5 space-y-1.5">{resto.map(fila)}</ol>
        </details>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dona: una parte de un todo con pocas categorías (hasta 6)
// ---------------------------------------------------------------------------

export interface Porcion extends Dato {
  color: string;
}

export function Dona({ datos, total, centro, detalleCentro }: { datos: Porcion[]; total: number; centro?: string; detalleCentro?: string }) {
  const r = 47;
  const c = 2 * Math.PI * r;
  // 2 px de superficie entre porciones (si hay más de una).
  const hueco = datos.filter((d) => d.cantidad > 0).length > 1 ? 2 : 0;
  // Dónde empieza cada porción: la suma de las anteriores.
  const inicios = datos.map((_, i) => datos.slice(0, i).reduce((s, d) => s + (total > 0 ? (d.cantidad / total) * c : 0), 0));
  return (
    // La leyenda va al costado solo si la tarjeta es ancha (consulta de contenedor, no de pantalla).
    <div className="@container">
    <div className="flex flex-col items-center gap-5 @md:flex-row @md:items-center">
      <svg viewBox="0 0 140 140" className="size-44 shrink-0" role="img" aria-label={datos.map((d) => `${d.etiqueta}: ${numero(d.cantidad)}`).join(", ")}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--color-neutro-fondo)" strokeWidth="28" />
        {datos.map((d, i) => {
          const largo = total > 0 ? (d.cantidad / total) * c : 0;
          const tramo = (
            <circle
              key={d.etiqueta}
              cx="70"
              cy="70"
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth="28"
              strokeDasharray={`${Math.max(largo - hueco, 0)} ${c}`}
              strokeDashoffset={-inicios[i]}
              transform="rotate(-90 70 70)"
            >
              <title>{`${d.etiqueta}: ${numero(d.cantidad)} (${pct(d.cantidad, total)})`}</title>
            </circle>
          );
          return tramo;
        })}
        {centro ? (
          <text x="70" y={detalleCentro ? 68 : 75} textAnchor="middle" className="fill-institucional font-display text-[22px] font-bold">
            {centro}
          </text>
        ) : null}
        {detalleCentro ? (
          <text x="70" y="87" textAnchor="middle" className="fill-texto-secundario text-[10px]">
            {detalleCentro}
          </text>
        ) : null}
      </svg>
      <Leyenda items={datos.map((d) => ({ color: d.color, etiqueta: d.etiqueta, valor: `${numero(d.cantidad)} · ${pct(d.cantidad, total)}` }))} vertical />
    </div>
    </div>
  );
}

export function Leyenda({ items, vertical = false }: { items: { color: string; etiqueta: string; valor?: string; linea?: boolean }[]; vertical?: boolean }) {
  return (
    <ul className={vertical ? "w-full min-w-0 space-y-2" : "flex flex-wrap gap-x-4 gap-y-1.5"}>
      {items.map((i) => (
        <li key={i.etiqueta} className="flex min-w-0 items-center gap-2 text-[13px] text-texto">
          <span aria-hidden="true" className={i.linea ? "h-[3px] w-5 shrink-0 rounded-full" : "h-2.5 w-6 shrink-0 rounded-[3px]"} style={{ background: i.color }} />
          <span className="min-w-0 flex-1 truncate">{i.etiqueta}</span>
          {i.valor ? <span className="shrink-0 text-texto-secundario tabular-nums">{i.valor}</span> : null}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Columnas: distribución por rangos ordenados (edad, antigüedad, categoría)
// ---------------------------------------------------------------------------

export function Columnas({ datos, total, color = colorSerie(1), etiquetaEje }: { datos: Dato[]; total: number; color?: string; etiquetaEje?: string }) {
  if (!datos.length) return <p className="text-sm text-texto-secundario">Sin datos para este filtro.</p>;
  const max = Math.max(...datos.map((d) => d.cantidad), 1);
  return (
    <figure>
      <div className="relative flex h-52 items-end gap-2 border-b border-grilla sm:gap-3">
        {/* Grilla tenue detrás de las columnas. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((k) => (
            <span key={k} className="border-t border-grilla" />
          ))}
        </div>
        {datos.map((d) => (
          <div key={d.etiqueta} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${d.etiqueta}: ${numero(d.cantidad)} (${pct(d.cantidad, total)})`}>
            <span className="text-[11.5px] font-semibold text-institucional tabular-nums">{numero(d.cantidad)}</span>
            <span className="w-full max-w-12 rounded-t-[6px] transition-opacity hover:opacity-85" style={{ height: `${(d.cantidad / max) * 80}%`, background: color }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 sm:gap-2.5">
        {datos.map((d) => (
          <span key={d.etiqueta} className="min-w-0 flex-1 text-center text-[11px] leading-tight text-texto-secundario">
            {d.etiqueta}
          </span>
        ))}
      </div>
      {etiquetaEje ? <figcaption className="mt-2 text-center text-xs text-texto-secundario">{etiquetaEje}</figcaption> : null}
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Pirámide: edad por sexo
// ---------------------------------------------------------------------------

export function Piramide({ filas }: { filas: { rango: string; mujeres: number; varones: number }[] }) {
  const max = Math.max(...filas.flatMap((f) => [f.mujeres, f.varones]), 1);
  const [colorMujeres, colorVarones] = [colorSerie(2), colorSerie(1)];
  return (
    <figure>
      <div className="mb-3">
        <Leyenda
          items={[
            { color: colorMujeres, etiqueta: "Mujeres" },
            { color: colorVarones, etiqueta: "Varones" },
          ]}
        />
      </div>
      <div className="space-y-1.5">
        {[...filas].reverse().map((f) => (
          <div key={f.rango} className="grid grid-cols-[1fr_4.5rem_1fr] items-center gap-2 text-[12.5px]" title={`${f.rango}: ${numero(f.mujeres)} mujeres, ${numero(f.varones)} varones`}>
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-texto-secundario tabular-nums">{numero(f.mujeres)}</span>
              <span className="h-3.5 rounded-l-[4px]" style={{ width: `${(f.mujeres / max) * 75}%`, background: colorMujeres }} />
            </div>
            <span className="text-center font-semibold text-institucional">{f.rango}</span>
            <div className="flex items-center gap-1.5">
              <span className="h-3.5 rounded-r-[4px]" style={{ width: `${(f.varones / max) * 75}%`, background: colorVarones }} />
              <span className="text-texto-secundario tabular-nums">{numero(f.varones)}</span>
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Líneas: evolución en el tiempo
// ---------------------------------------------------------------------------

export interface Serie {
  nombre: string;
  color: string;
  puntos: { fecha: string; cantidad: number }[];
}

/** Escala «linda» para el eje Y: 0 y 4 o 5 marcas redondas. Con `enteros`, el paso mínimo es 1. */
function marcasEje(max: number, enteros: boolean): number[] {
  if (max <= 0) return [0, 1];
  const paso0 = max / 4;
  const potencia = 10 ** Math.floor(Math.log10(paso0));
  const paso0Redondo = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= paso0) ?? 10 * potencia;
  const paso = enteros ? Math.max(1, Math.round(paso0Redondo)) : paso0Redondo;
  const marcas: number[] = [];
  for (let k = 0; k * paso <= max + paso * 0.001; k++) marcas.push(Number((k * paso).toFixed(6)));
  if (marcas[marcas.length - 1] < max) marcas.push(Number((marcas.length * paso).toFixed(6)));
  return marcas;
}

/**
 * Curva suave que pasa por todos los puntos sin pasarse de largo (monótona, Fritsch-Carlson):
 * entre dos valores iguales queda plana y nunca inventa un pico que no está en los datos.
 */
export function curva(p: readonly (readonly [number, number])[]): string {
  if (p.length === 0) return "";
  if (p.length < 3) return p.map(([px, py], i) => `${i ? "L" : "M"}${px},${py}`).join(" ");
  const n = p.length;
  const dx = p.slice(1).map((q, i) => q[0] - p[i][0]);
  const m = p.slice(1).map((q, i) => (dx[i] === 0 ? 0 : (q[1] - p[i][1]) / dx[i]));
  const t = p.map((_, i) => (i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${p[i][0] + h},${p[i][1] + t[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - t[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return d;
}

/** Un id de SVG a partir de un texto (para el degradé de cada gráfico). */
const idDe = (texto: string) => texto.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase();

const compacto = (n: number) => (n >= 10_000 ? `${numero(Math.round(n / 1000))} mil` : numero(n));

export function Lineas({
  series,
  titulo,
  desdeCero = true,
  valor = numero,
  etiquetaFecha = formatoFecha,
}: {
  series: Serie[];
  titulo: string;
  desdeCero?: boolean;
  /** Cómo se escribe un valor (por defecto, entero). */
  valor?: (n: number) => string;
  /** Cómo se escribe una fecha en la tabla y en los rótulos (por defecto, dd/mm/aaaa). */
  etiquetaFecha?: (f: string) => string;
}) {
  const fechas = [...new Set(series.flatMap((s) => s.puntos.map((p) => p.fecha)))].sort();
  if (fechas.length === 0) return <p className="text-sm text-texto-secundario">Todavía no hay datos para esta serie.</p>;
  const [ancho, alto, izq, der, arriba, abajo] = [760, 260, 52, 16, 12, 28];
  const valores = series.flatMap((s) => s.puntos.map((p) => p.cantidad));
  const marcas = marcasEje(Math.max(...valores), valor === numero);
  const minimo = desdeCero ? 0 : Math.min(...valores);
  const piso = desdeCero ? 0 : marcas.filter((m) => m <= minimo).at(-1) ?? 0;
  const techo = marcas[marcas.length - 1];
  const t0 = Date.parse(fechas[0]);
  const t1 = Date.parse(fechas[fechas.length - 1]);
  const x = (f: string) => izq + (t1 === t0 ? (ancho - izq - der) / 2 : ((Date.parse(f) - t0) / (t1 - t0)) * (ancho - izq - der));
  const y = (v: number) => arriba + (1 - (v - piso) / (techo - piso || 1)) * (alto - arriba - abajo);
  // Hasta 6 marcas en el eje X, repartidas parejas en el tiempo (los cortes no tienen un ritmo fijo:
  // si se eligieran por posición, se amontonarían donde hay muchas fechas seguidas).
  const nMarcas = t1 === t0 ? 1 : Math.min(6, fechas.length);
  // Con pocas fechas, las marcas son las fechas mismas (por ejemplo, los períodos de evaluación).
  const fechasEje = fechas.length <= 6 ? fechas : [
    ...new Map(
      Array.from({ length: nMarcas }, (_, k) => new Date(t0 + (nMarcas === 1 ? 0 : (k / (nMarcas - 1)) * (t1 - t0))).toISOString().slice(0, 10)).map(
        (f) => [mesAnio(f), f] as const,
      ),
    ).values(),
  ];
  return (
    <figure className="min-w-0">
      {series.length > 1 ? (
        <div className="mb-3">
          <Leyenda items={series.map((s) => ({ color: s.color, etiqueta: s.nombre, linea: true }))} />
        </div>
      ) : null}
      {/* En pantallas angostas el gráfico se desplaza dentro de su caja para que el texto siga legible. */}
      <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${ancho} ${alto}`} className="h-auto w-full min-w-[540px]" role="img" aria-label={`${titulo}. El detalle está en la tabla de abajo.`}>
        {marcas
          .filter((m) => m >= piso)
          .map((m) => (
            <g key={m}>
              <line x1={izq} x2={ancho - der} y1={y(m)} y2={y(m)} stroke="var(--color-grilla)" strokeWidth="1" />
              <text x={izq - 8} y={y(m) + 4} textAnchor="end" className="fill-texto-secundario text-[11px] tabular-nums">
                {valor === numero ? compacto(m) : valor(m)}
              </text>
            </g>
          ))}
        {fechasEje.map((f) => (
          <text key={f} x={x(f)} y={alto - 8} textAnchor="middle" className="fill-texto-secundario text-[11px]">
            {mesAnio(f)}
          </text>
        ))}
        {series.map((s, n) => {
          const pts = [...s.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha));
          const ultimo = pts[pts.length - 1];
          const xy = pts.map((p) => [x(p.fecha), y(p.cantidad)] as const);
          const linea = curva(xy);
          // Con una sola serie, el área debajo de la línea (con varias se taparían).
          const idArea = `area-${idDe(titulo)}-${n}`;
          return (
            <g key={s.nombre}>
              {series.length === 1 && xy.length > 1 ? (
                <>
                  <defs>
                    <linearGradient id={idArea} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={s.color} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={`${linea} L${xy[xy.length - 1][0]},${y(piso)} L${xy[0][0]},${y(piso)} Z`} fill={`url(#${idArea})`} />
                </>
              ) : null}
              <path d={linea} fill="none" stroke={s.color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
              {/* Un punto en cada valor si no son demasiados; el último, más grande. */}
              {pts.length <= 40
                ? pts.slice(0, -1).map((p) => <circle key={p.fecha} cx={x(p.fecha)} cy={y(p.cantidad)} r="3" fill={s.color} stroke="var(--color-superficie)" strokeWidth="1.5" />)
                : null}
              {ultimo ? <circle cx={x(ultimo.fecha)} cy={y(ultimo.cantidad)} r="4.5" fill={s.color} stroke="var(--color-superficie)" strokeWidth="2" /> : null}
              {/* Zonas de hover más grandes que la marca, con el valor de cada punto. */}
              {pts.map((p) => (
                <circle key={p.fecha} cx={x(p.fecha)} cy={y(p.cantidad)} r="9" fill="transparent" className="hover:fill-institucional/10">
                  <title>{`${s.nombre} · ${etiquetaFecha(p.fecha)}: ${valor(p.cantidad)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      </div>
      <TablaSeries series={series} fechas={fechas} valor={valor} etiquetaFecha={etiquetaFecha} />
    </figure>
  );
}

/** La tabla de cada gráfico de líneas, plegada: es la vista accesible y la forma de leer valores exactos. */
function TablaSeries({ series, fechas, valor: escribir, etiquetaFecha }: { series: Serie[]; fechas: string[]; valor: (n: number) => string; etiquetaFecha: (f: string) => string }) {
  const valor = new Map(series.flatMap((s) => s.puntos.map((p) => [`${s.nombre}|${p.fecha}`, p.cantidad] as const)));
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-[13px] font-semibold text-primario hover:underline">Ver los datos en una tabla</summary>
      <div className="mt-2 max-h-80 overflow-auto rounded-control border border-borde">
        <table className="w-full text-[12.5px] tabular-nums">
          <thead className="sticky top-0 bg-superficie-azul text-left text-institucional">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">
                Fecha
              </th>
              {series.map((s) => (
                <th key={s.nombre} scope="col" className="px-3 py-2 text-right font-semibold">
                  {s.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...fechas].reverse().map((f) => (
              <tr key={f} className="border-t border-borde">
                <th scope="row" className="px-3 py-1.5 text-left font-normal text-texto-secundario">
                  {etiquetaFecha(f)}
                </th>
                {series.map((s) => {
                  const v = valor.get(`${s.nombre}|${f}`);
                  return (
                    <td key={s.nombre} className="px-3 py-1.5 text-right">
                      {v === undefined ? "—" : escribir(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Tabla simple
// ---------------------------------------------------------------------------

export function Tabla({ columnas, filas, pie }: { columnas: { titulo: string; derecha?: boolean }[]; filas: ReactNode[][]; pie?: ReactNode[] }) {
  return (
    <div className="overflow-x-auto rounded-control border border-borde">
      <table className="w-full text-[13px] tabular-nums">
        <thead className="bg-superficie-azul text-institucional">
          <tr>
            {columnas.map((c) => (
              <th key={c.titulo} scope="col" className={`px-3 py-2 font-semibold whitespace-nowrap ${c.derecha ? "text-right" : "text-left"}`}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-t border-borde hover:bg-fondo">
              {f.map((celda, j) => (
                <td key={j} className={`px-3 py-1.5 ${columnas[j]?.derecha ? "text-right" : "text-left"}`}>
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {pie ? (
          <tfoot className="border-t-2 border-borde font-semibold text-institucional">
            <tr>
              {pie.map((celda, j) => (
                <td key={j} className={`px-3 py-2 ${columnas[j]?.derecha ? "text-right" : "text-left"}`}>
                  {celda}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
