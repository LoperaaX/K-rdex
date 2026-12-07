-- Ejecutar después de mantenimiento-programado.sql.
begin;

create table public.kx_moto_rodaje (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  km numeric not null check (km >= 0 and km <= 2147483647),
  unique (user_id, fecha)
);

alter table public.kx_moto_rodaje enable row level security;
revoke all on public.kx_moto_rodaje from anon, authenticated;
grant select, insert, update on public.kx_moto_rodaje to authenticated;
create policy "Lecturas propias" on public.kx_moto_rodaje for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.kx_registrar_rodaje() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.km_actual is null then
    return new;
  end if;
  insert into public.kx_moto_rodaje (user_id, fecha, km)
  values (new.user_id, (pg_catalog.now() at time zone 'America/Bogota')::date, new.km_actual)
  on conflict (user_id, fecha) do update set km = excluded.km;
  return new;
end;
$$;

revoke all on function public.kx_registrar_rodaje() from public;
create trigger kx_registrar_rodaje after insert or update of km_actual on public.kx_moto_estado
  for each row execute function public.kx_registrar_rodaje();

alter table public.kx_moto_mantenimientos
  add column aceite_marca text check (char_length(aceite_marca) <= 120),
  add column filtro_referencia text check (char_length(filtro_referencia) <= 120),
  add column costo integer check (costo >= 0),
  add column factura_path text check (split_part(factura_path, '/', 1) = user_id::text);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kx-moto-facturas', 'kx-moto-facturas', false, 5242880, array['image/jpeg','image/png','image/webp']);

create policy "Carpetas privadas de facturas de moto" on storage.objects as restrictive for all
  using (bucket_id <> 'kx-moto-facturas' or (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id <> 'kx-moto-facturas' or (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Ver fotos de facturas propias" on storage.objects for select to authenticated
  using (bucket_id = 'kx-moto-facturas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Guardar fotos de facturas propias" on storage.objects for insert to authenticated
  with check (bucket_id = 'kx-moto-facturas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Retirar fotos de facturas propias" on storage.objects for delete to authenticated
  using (bucket_id = 'kx-moto-facturas' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
