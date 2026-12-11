-- Migue, el asistente con IA (D-017, estándar DIA 05). Contesta preguntas sobre el tablero y redacta
-- informes. Solo lee datos agregados: esta migración guarda qué se le preguntó, cuánto se le
-- preguntó y los informes que redactó.
--
--   1. consultas_migue: cada consulta (chat o informe), con el resultado, las herramientas, la
--      duración, los tokens, el modelo, la pantalla y la pregunta y la respuesta recortadas a 500
--      caracteres. Solo inserción; se borra a los 90 días (purgar_migue).
--   2. consumo_migue: el contador de consultas al modelo por persona y por hora (tope). La clave es
--      un HMAC del usuario con SESSION_SECRET, nunca el id en claro. El contador solo sube.
--   3. informes: los informes redactados. Solo cifras agregadas, nunca datos de agentes.
--   4. purgar_migue(): la retención, en la base. La llama la tarea programada de cada hora.

create table consultas_migue (
  id bigint generated always as identity primary key,
  en timestamptz not null default now(),
  canal text not null check (canal in ('chat', 'informe')),
  resultado text not null check (resultado in ('respondida', 'sin_respuesta', 'fallback', 'tope', 'rechazada', 'error')),
  -- Las de src/features/migue/herramientas.ts y nada más.
  herramientas text[] not null default '{}' check (
    cardinality(herramientas) <= 20
    and herramientas <@ array['nomina', 'evolucion_nomina', 'altas_y_bajas', 'auditorias', 'catalogo', 'como_se_usa']::text[]),
  duracion_ms integer not null check (duracion_ms >= 0),
  tokens_entrada integer check (tokens_entrada >= 0),
  tokens_salida integer check (tokens_salida >= 0),
  modelo text check (modelo is null or char_length(modelo) between 1 and 100),
  pantalla text check (pantalla is null or pantalla ~ '^[a-z][a-z0-9-]{0,39}$'),
  pregunta text not null check (char_length(pregunta) <= 500),
  respuesta text not null check (char_length(respuesta) <= 500),
  usuario_id uuid not null references usuarios (id) on delete restrict
);
create index consultas_migue_en on consultas_migue (en);

create function consultas_migue_proteger() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.en >= now() - interval '90 days' then
      raise exception 'consultas_migue: solo se borran las consultas de más de 90 días (purgar_migue)';
    end if;
    return old;
  end if;
  raise exception 'consultas_migue es solo inserción: % rechazado', tg_op;
end
$$;
create trigger consultas_migue_proteger before update or delete on consultas_migue
  for each row execute function consultas_migue_proteger();
create trigger consultas_migue_proteger_truncate before truncate on consultas_migue
  for each statement execute function consultas_migue_proteger();

create table consumo_migue (
  -- HMAC-SHA256 en base64url, recortado a 32 caracteres (src/features/migue/tope.ts).
  clave text not null check (clave ~ '^[A-Za-z0-9_-]{32}$'),
  ventana timestamptz not null,
  consultas integer not null default 0 check (consultas >= 0),
  primary key (clave, ventana)
);
create index consumo_migue_ventana on consumo_migue (ventana);

create function consumo_migue_proteger() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.clave <> old.clave or new.ventana <> old.ventana or new.consultas < old.consultas then
      raise exception 'consumo_migue: el contador solo sube';
    end if;
    return new;
  end if;
  if old.ventana >= now() - interval '1 day' then
    raise exception 'consumo_migue: una hora se borra recién al día siguiente (purgar_migue)';
  end if;
  return old;
end
$$;
create trigger consumo_migue_proteger before update or delete on consumo_migue
  for each row execute function consumo_migue_proteger();

create table informes (
  id uuid primary key default gen_random_uuid(),
  creado_at timestamptz not null default now(),
  usuario_id uuid not null references usuarios (id) on delete restrict,
  titulo text not null check (char_length(titulo) between 1 and 200),
  -- Qué se pidió: tema, período, secretaría e indicaciones (src/features/informes/alcance.ts).
  alcance jsonb not null,
  -- Lo que escribió Migue (o el texto armado sin modelo).
  texto text not null check (char_length(texto) <= 20000),
  -- Las cifras agregadas del informe, para las tablas y el PDF. Nunca datos de agentes.
  datos jsonb not null,
  modelo text check (modelo is null or char_length(modelo) between 1 and 100)
);
create index informes_creado on informes (creado_at desc);

create function purgar_migue() returns void language sql as $$
  delete from consultas_migue where en < now() - interval '90 days';
  delete from consumo_migue where ventana < now() - interval '1 day';
$$;

alter table consultas_migue enable row level security;
alter table consumo_migue enable row level security;
alter table informes enable row level security;
