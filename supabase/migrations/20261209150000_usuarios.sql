-- Ingreso con usuario y contraseña propios (D-012). Las cuentas las crea la DIA con
-- `npm run usuario:crear`; cada persona elige su contraseña al primer ingreso.

create table usuarios (
  id uuid primary key default gen_random_uuid(),
  -- Correo en minúsculas: es el usuario con el que se ingresa.
  usuario text not null unique check (usuario = lower(usuario) and length(usuario) between 3 and 254),
  nombre text not null check (length(nombre) between 1 and 120),
  -- scrypt$N$r$p$sal$hash (src/lib/auth/clave.ts). Nunca la contraseña.
  clave_hash text not null,
  debe_cambiar_clave boolean not null default true,
  activo boolean not null default true,
  -- Sube al cambiar o restablecer la contraseña: cierra las sesiones abiertas.
  sesion_version integer not null default 1,
  ultimo_ingreso_at timestamptz,
  creado_at timestamptz not null default now()
);

-- Para el límite de intentos: 5 fallidos cada 15 minutos por cuenta y 20 por IP.
create table intentos_ingreso (
  id bigint generated always as identity primary key,
  usuario text not null,
  ip text not null,
  exitoso boolean not null,
  creado_at timestamptz not null default now()
);
create index intentos_ingreso_recientes on intentos_ingreso (creado_at);

alter table usuarios enable row level security;
alter table intentos_ingreso enable row level security;
