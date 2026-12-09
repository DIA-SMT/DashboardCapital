-- Cuentas que administran a las demás desde la sección Usuarios (D-014). Solo agrega una columna:
-- la versión anterior la ignora.
alter table usuarios add column administra boolean not null default false;
