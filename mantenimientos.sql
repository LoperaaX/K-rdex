-- Ejecutar en el SQL Editor de Supabase antes de publicar Mi moto.
begin;

create table if not exists public.kx_moto_mantenimientos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  fecha date not null,
  km integer check (km >= 0),
  contenido text not null check (char_length(btrim(contenido)) between 1 and 8000),
  plazo_cantidad integer check (plazo_cantidad between 1 and 365),
  plazo_unidad text check (plazo_unidad in ('dias', 'semanas', 'meses')),
  created_at timestamptz not null default now(),
  check ((plazo_cantidad is null) = (plazo_unidad is null))
);

create index if not exists kx_moto_mantenimientos_user_id_id_idx
  on public.kx_moto_mantenimientos (user_id, id);

alter table public.kx_moto_mantenimientos enable row level security;

drop policy if exists "Cada usuario gestiona sus mantenimientos" on public.kx_moto_mantenimientos;
create policy "Cada usuario gestiona sus mantenimientos"
  on public.kx_moto_mantenimientos
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.kx_moto_mantenimientos from anon, authenticated;
grant select, insert, update, delete on public.kx_moto_mantenimientos to authenticated;

commit;
