-- Fuentes que se sincronizan desde planillas de Google (D-007) y sus datos, ya minimizados (D-008).
-- Cada sincronización reemplaza los datos de su fuente: la planilla es la fuente de verdad.

create table fuentes (
  id text primary key check (id in ('altas', 'bajas', 'reubicaciones', 'controles', 'licencias', 'evaluaciones', 'seleccion', 'censo')),
  -- Referencias a las planillas: IDs de Google Sheets (o «ejemplo:…» / «local:…» en desarrollo).
  planillas text[] not null default '{}',
  activa boolean not null default true,
  sincronizada_at timestamptz,
  estado text check (estado in ('ok', 'sin-cambios', 'error')),
  mensaje text,
  filas integer,
  avisos jsonb not null default '[]',
  -- sha256 de lo leído: si no cambió, no se vuelve a escribir.
  huella text
);

insert into fuentes (id) values ('altas'), ('bajas'), ('reubicaciones'), ('controles'), ('licencias'), ('evaluaciones'), ('seleccion'), ('censo');

create table sincronizaciones (
  id bigint generated always as identity primary key,
  fuente text not null references fuentes (id) on delete cascade,
  origen text not null check (origen in ('automatica', 'manual')),
  inicio timestamptz not null default now(),
  fin timestamptz,
  estado text check (estado in ('ok', 'sin-cambios', 'error')),
  filas integer,
  mensaje text
);
create index sincronizaciones_fuente_inicio on sincronizaciones (fuente, inicio desc);

create table movimientos (
  tipo text not null check (tipo in ('alta', 'baja')),
  legajo integer not null,
  fecha date not null,
  fecha_ingreso date,
  convenio_codigo integer,
  convenio text,
  categoria text,
  reparticion_codigo integer,
  reparticion text,
  secretaria text,
  edad smallint check (edad between 14 and 100),
  motivo text,
  motivo_codigo text,
  anios_trabajados numeric(5, 1),
  primary key (tipo, legajo, fecha)
);
create index movimientos_fecha on movimientos (fecha);

create table reubicaciones (
  id bigint generated always as identity primary key,
  legajo integer,
  convenio text,
  sexo text,
  edad smallint check (edad between 14 and 100),
  origen text,
  destino text,
  secretaria_origen text,
  secretaria_destino text,
  motivo text,
  estado text,
  solicita text,
  fecha_inicio date,
  fecha_instrumento date
);

create table controles (
  id bigint generated always as identity primary key,
  fecha date not null,
  hora text,
  turno text,
  tipo text,
  lugar text,
  reparticion_codigo integer,
  reparticion text,
  secretaria text,
  auditados integer not null check (auditados >= 0),
  presentes integer,
  ausentes integer,
  cumplio_horario text,
  fin_de_semana boolean not null default false,
  novedades jsonb not null default '{}'
);
create index controles_fecha on controles (fecha);

create table licencias (
  id bigint generated always as identity primary key,
  reparticion text,
  codigo text,
  tipo text,
  fecha_parte date,
  desde date not null,
  hasta date,
  dias numeric(6, 1),
  horas numeric(6, 1)
);
create index licencias_desde on licencias (desde);

create table evaluaciones (
  periodo text not null,
  mes date,
  legajo integer not null,
  evaluado boolean,
  recontratado boolean,
  nota text,
  puntaje numeric(6, 2),
  reparticion text,
  secretaria text,
  convenio text,
  funcion text,
  faltas_con_aviso integer,
  faltas_sin_aviso integer,
  llegadas_tarde integer,
  competencias jsonb not null default '{}',
  primary key (periodo, legajo)
);

-- Conteos agregados del censo y de la selección de personal: no hay filas por persona.
create table conteos (
  fuente text not null check (fuente in ('censo', 'seleccion')),
  grupo text not null,
  dimension text not null,
  categoria text not null,
  cantidad integer not null check (cantidad >= 0),
  primary key (fuente, grupo, dimension, categoria)
);

alter table fuentes enable row level security;
alter table sincronizaciones enable row level security;
alter table movimientos enable row level security;
alter table reubicaciones enable row level security;
alter table controles enable row level security;
alter table licencias enable row level security;
alter table evaluaciones enable row level security;
alter table conteos enable row level security;
