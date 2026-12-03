-- Ejecutar en el SQL Editor del proyecto de Supabase de Mi Kárdex.
-- Los horarios quedan en la misma tabla y usan las políticas de cada materia.
alter table public.kx_materias
  add column if not exists horarios jsonb;
