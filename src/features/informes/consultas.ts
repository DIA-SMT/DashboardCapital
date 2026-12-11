import "server-only";
import type { Consulta } from "@/lib/db";
import { esAlcance, type Alcance } from "./alcance";
import type { DatosInforme } from "./redactar";

/** Los informes guardados (tabla informes, D-017). Solo cifras agregadas y el texto de Migue. */

export interface Informe {
  id: string;
  creado_at: Date;
  titulo: string;
  alcance: Alcance;
  texto: string;
  datos: DatosInforme;
  modelo: string | null;
  autor: string;
}

export interface FilaInforme {
  id: string;
  creado_at: Date;
  titulo: string;
  autor: string;
  con_modelo: boolean;
}

export async function guardarInforme(
  q: Consulta,
  d: { usuarioId: string; titulo: string; alcance: Alcance; texto: string; datos: DatosInforme; modelo: string | null },
): Promise<string> {
  const [fila] = await q<{ id: string }>(
    `insert into informes (usuario_id, titulo, alcance, texto, datos, modelo)
     values ($1, $2, $3::text::jsonb, $4, $5::text::jsonb, $6) returning id`,
    [d.usuarioId, d.titulo, JSON.stringify(d.alcance), d.texto, JSON.stringify(d.datos), d.modelo],
  );
  return fila.id;
}

export async function listarInformes(q: Consulta, limite = 30): Promise<FilaInforme[]> {
  return q<FilaInforme>(
    `select i.id, i.creado_at, i.titulo, u.nombre as autor, i.modelo is not null as con_modelo
     from informes i join usuarios u on u.id = i.usuario_id
     order by i.creado_at desc limit $1`,
    [limite],
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function leerInforme(q: Consulta, id: string): Promise<Informe | null> {
  if (!UUID.test(id)) return null;
  const [i] = await q<Omit<Informe, "alcance"> & { alcance: unknown }>(
    `select i.id, i.creado_at, i.titulo, i.alcance, i.texto, i.datos, i.modelo, u.nombre as autor
     from informes i join usuarios u on u.id = i.usuario_id where i.id = $1`,
    [id],
  );
  if (!i || !esAlcance(i.alcance)) return null;
  return { ...i, alcance: i.alcance };
}
