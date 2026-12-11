import { Columnas, colorSerie, Lineas, Ranking } from "@/components/graficos";
import { mesLargo } from "@/lib/fechas";
import { escribir, type Grafico } from "../graficos";

/** Un gráfico del informe, con los gráficos del tablero. El PDF dibuja el mismo con `dibujo()`. */
export function GraficoInforme({ grafico: g }: { grafico: Grafico }) {
  if (g.tipo === "barras") {
    const textos = new Map(g.filas.map((f) => [f.etiqueta, f.texto]));
    return (
      <div>
        <Ranking
          datos={g.filas.map((f) => ({ etiqueta: f.etiqueta, cantidad: f.valor }))}
          total={g.filas.reduce((s, f) => s + f.valor, 0)}
          limite={g.filas.length}
          color={colorSerie(g.serie)}
          valor={(d) => textos.get(d.etiqueta) ?? ""}
        />
        {g.resto ? <p className="mt-2 text-[13px] text-texto-secundario">{g.resto}</p> : null}
      </div>
    );
  }
  if (g.tipo === "columnas") {
    return <Columnas datos={g.filas.map((f) => ({ etiqueta: f.etiqueta, cantidad: f.valor }))} total={g.filas.reduce((s, f) => s + f.valor, 0)} color={colorSerie(g.serie)} etiquetaEje={g.eje} />;
  }
  return (
    <Lineas
      titulo={g.titulo}
      series={g.series.map((s) => ({ nombre: s.nombre, color: colorSerie(s.serie), puntos: s.puntos.map((p) => ({ fecha: p.fecha, cantidad: p.valor })) }))}
      desdeCero={g.desdeCero}
      valor={(v) => escribir(g.formato, v)}
      etiquetaFecha={g.mensual ? mesLargo : undefined}
    />
  );
}
