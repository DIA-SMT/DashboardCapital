-- Tablero de Capital Humano · esquema inicial.
--
-- Un «corte» es la nómina exportada de Civitas en una fecha. Cada corte guarda una fila por
-- agente con lo que hace falta para los indicadores. Datos mínimos (Ley 25.326, D-004): no se
-- guardan nombre, CUIL, domicilio ni teléfono. El legajo identifica al agente entre cortes
-- (altas y bajas).

-- Convenios: el código que trae Civitas y el grupo con el que se cuenta la dotación.
-- grupo null = no se cuenta (proceso de baja, adscriptos, códigos sin uso). Reemplaza la hoja GUIAS.
create table convenios (
  codigo integer primary key,
  nombre text not null,
  grupo text check (grupo in ('PLANTA PERMANENTE', 'CONTRATADO', 'DOCENTE', 'FUNCIONARIO', 'GABINETE', 'TEMPORARIO'))
);

insert into convenios (codigo, nombre, grupo) values
  (1, 'PLANTA PERMANENTE', 'PLANTA PERMANENTE'),
  (2, 'PLANTA PERMANENTE', 'PLANTA PERMANENTE'),
  (3, 'PLANTA PERMANENTE', 'PLANTA PERMANENTE'),
  (4, 'PLANTA PERMANENTE', 'PLANTA PERMANENTE'),
  (5, 'PROCESO DE BAJA', null),
  (6, 'CONTRATADO', 'CONTRATADO'),
  (7, 'CONTRATADO', 'CONTRATADO'),
  (8, 'CONTRATADO', 'CONTRATADO'),
  (9, 'ADSCRIPTO AL CONSEJO', null),
  (11, 'PROCESO DE BAJA', null),
  (14, 'DOCENTE', 'DOCENTE'),
  (15, 'CONTRATADO', 'CONTRATADO'),
  (16, 'DOCENTE', 'DOCENTE'),
  (17, 'TEMPORARIO', 'TEMPORARIO'),
  (18, 'FUNCIONARIO', 'FUNCIONARIO'),
  (19, 'GABINETE', 'GABINETE');

create table cortes (
  id integer generated always as identity primary key,
  fecha date not null unique,
  archivo text not null,
  filas integer not null,
  -- Lo que el importador avisó (columnas faltantes, códigos desconocidos…), para mostrarlo en Datos.
  avisos jsonb not null default '[]'::jsonb,
  cargado_at timestamptz not null default now()
);

create table agentes_corte (
  corte_id integer not null references cortes (id) on delete cascade,
  legajo integer not null,
  convenio_codigo integer,
  situacion text,
  reparticion_codigo integer,
  reparticion text,
  secretaria text,
  lugar_trabajo_codigo integer,
  reparticion_trabajo text,
  secretaria_trabajo text,
  categoria integer,
  fecha_nacimiento date,
  edad integer check (edad between 14 and 100),
  sexo text,
  antiguedad_anios integer,
  fecha_ingreso date,
  fecha_fin_contrato date,
  fecha_egreso date,
  funcion text,
  agrupamiento text,
  localidad text,
  tipo_titulo text,
  nivel_titulo text,
  titulo text,
  primary key (corte_id, legajo)
);

create index agentes_corte_secretaria on agentes_corte (corte_id, secretaria);
create index agentes_corte_reparticion on agentes_corte (corte_id, reparticion_codigo);

-- Totales de antes de que hubiera cortes completos (hojas CANTIDAD AGENTES y POR SECRETARIA
-- de la planilla). Solo se usan en Evolución para las fechas que no tienen corte.
create table series_historicas (
  fecha date not null,
  dimension text not null check (dimension in ('convenio', 'secretaria')),
  categoria text not null,
  cantidad integer not null check (cantidad >= 0),
  primary key (fecha, dimension, categoria)
);

-- La dotación: los agentes de convenios que se cuentan, con su grupo.
create view dotacion as
  select a.*, c.grupo
  from agentes_corte a
  join convenios c on c.codigo = a.convenio_codigo
  where c.grupo is not null;

-- La app accede con el dueño de las tablas; RLS cierra el acceso desde la API de Supabase.
alter table convenios enable row level security;
alter table cortes enable row level security;
alter table agentes_corte enable row level security;
alter table series_historicas enable row level security;
