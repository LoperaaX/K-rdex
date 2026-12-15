begin;

alter table public.kx_materias
  add column if not exists carpeta_url text;

alter table public.kx_actividades
  add column if not exists es_parcial boolean not null default false
    check (not es_parcial or tipo = 'evaluacion');

notify pgrst, 'reload schema';
commit;
