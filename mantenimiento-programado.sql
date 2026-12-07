-- Ejecutar después de mantenimiento-seguimiento.sql.
begin;

alter table public.kx_moto_mantenimientos
  add column programado boolean not null default false,
  add constraint kx_moto_mantenimientos_programado check (not programado or seguimiento is not null);

create unique index kx_moto_mantenimientos_programado_por_servicio
  on public.kx_moto_mantenimientos (user_id, seguimiento) where programado;

commit;
