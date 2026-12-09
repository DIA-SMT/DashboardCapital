-- Civitas como fuente automática de la nómina, las altas y las bajas (D-010).
-- Solo agrega: la fuente nueva y de dónde salió cada corte.

alter table fuentes drop constraint fuentes_id_check;
alter table fuentes add constraint fuentes_id_check
  check (id in ('civitas', 'altas', 'bajas', 'reubicaciones', 'controles', 'licencias', 'evaluaciones', 'seleccion', 'censo'));
-- Para Civitas, `planillas` vale '{civitas}' cuando está en uso: la conexión está en el entorno.
insert into fuentes (id) values ('civitas');

-- «archivo»: el .xlsx subido en Datos. «civitas»: la sincronización, que deja un corte por mes
-- (el del mes en curso se reemplaza en cada lectura).
alter table cortes add column origen text not null default 'archivo' check (origen in ('archivo', 'civitas'));
