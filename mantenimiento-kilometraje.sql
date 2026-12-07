-- Ejecutar después de mantenimientos.sql y antes de publicar los plazos por kilometraje.
begin;

alter table public.kx_moto_mantenimientos
  alter column fecha drop not null,
  add column intervalo_km integer,
  add constraint kx_moto_mantenimientos_fecha_o_km check (fecha is not null or km is not null),
  add constraint kx_moto_mantenimientos_plazo_con_fecha check (plazo_cantidad is null or fecha is not null),
  add constraint kx_moto_mantenimientos_intervalo_con_km check (intervalo_km is null or (intervalo_km > 0 and km is not null));

commit;
