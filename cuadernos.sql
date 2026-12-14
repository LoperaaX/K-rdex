-- Ejecutar en el SQL Editor de Supabase de Kárdex.
-- Crea el almacenamiento privado de cuadernos sin mover las clases existentes.
begin;

create unique index if not exists kx_materias_cuaderno_owner_idx
  on public.kx_materias (user_id, id);

create table if not exists public.kx_cuaderno_secciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  materia_id uuid not null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, materia_id) references public.kx_materias(user_id, id) on delete cascade
);

create table if not exists public.kx_cuaderno_paginas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  seccion_id uuid not null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  resumen text not null default '',
  created_at timestamptz not null default now(),
  foreign key (user_id, seccion_id) references public.kx_cuaderno_secciones(user_id, id) on delete cascade
);

create index if not exists kx_cuaderno_secciones_materia_idx
  on public.kx_cuaderno_secciones (user_id, materia_id);
create index if not exists kx_cuaderno_paginas_seccion_idx
  on public.kx_cuaderno_paginas (user_id, seccion_id);

alter table public.kx_cuaderno_secciones enable row level security;
alter table public.kx_cuaderno_paginas enable row level security;

drop policy if exists "Propietario de la sección" on public.kx_cuaderno_secciones;
create policy "Propietario de la sección" on public.kx_cuaderno_secciones
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Propietario de la página" on public.kx_cuaderno_paginas;
create policy "Propietario de la página" on public.kx_cuaderno_paginas
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.kx_cuaderno_secciones, public.kx_cuaderno_paginas from public, anon, authenticated;
grant select, insert, update, delete on public.kx_cuaderno_secciones, public.kx_cuaderno_paginas to authenticated;

notify pgrst, 'reload schema';
commit;
