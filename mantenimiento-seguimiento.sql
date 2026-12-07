-- Ejecutar después de mantenimiento-kilometraje.sql.
begin;

alter table public.kx_moto_mantenimientos
  add column seguimiento text,
  add constraint kx_moto_mantenimientos_seguimiento check (
    seguimiento is null or
    (seguimiento in ('aceite', 'filtro_aire') and km is not null and intervalo_km is not null)
  );

update public.kx_moto_mantenimientos
set seguimiento = case lower(btrim(titulo))
  when 'cambio de aceite' then 'aceite'
  when 'cambio de filtro de aire' then 'filtro_aire'
end
where seguimiento is null and km is not null and intervalo_km is not null
  and lower(btrim(titulo)) in ('cambio de aceite', 'cambio de filtro de aire');

commit;
