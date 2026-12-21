-- Compras · carpetas de proyecto de SharePoint y su imputación a un proyecto de Roubo (ya ejecutado en Supabase)
-- RECONSTRUIDA el 21-12-2026 a partir del esquema en vivo de Supabase: el texto original no se conservó.
-- Rafa confirma que la 032 y la 033 eran Compras › Imputación; el reparto entre las dos es una deducción. Es idempotente.

create table if not exists public.compras_carpetas (
  carpeta text primary key,
  ruta text,
  proyecto_id bigint references public.proyectos(id) on delete set null,
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Sugerida','Imputada','Histórico','Sin proyecto')),
  sugerido_id bigint references public.proyectos(id) on delete set null,
  nota text,
  updated_at timestamptz default now(),
  updated_por text
);

alter table public.compras_carpetas enable row level security;
grant select, insert, update, delete on public.compras_carpetas to authenticated;

drop policy if exists compras_carpetas_ver on public.compras_carpetas;
create policy compras_carpetas_ver on public.compras_carpetas for select to authenticated
  using (es_perfil(variadic array['front','administracion']));
drop policy if exists compras_carpetas_alta on public.compras_carpetas;
create policy compras_carpetas_alta on public.compras_carpetas for insert to authenticated
  with check (es_perfil(variadic array['administracion']));
drop policy if exists compras_carpetas_editar on public.compras_carpetas;
create policy compras_carpetas_editar on public.compras_carpetas for update to authenticated
  using (es_perfil(variadic array['administracion'])) with check (es_perfil(variadic array['administracion']));

-- Al registrar un archivo de una carpeta de proyecto: si la carpeta es nueva se da de alta como Pendiente;
-- si ya está imputada, la factura sin proyecto pasa a ese proyecto.
create or replace function public.compras_archivo_imputa()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c record;
begin
  if new.carpeta_tipo = 'Proyecto' and new.carpeta is not null then
    select * into c from compras_carpetas where carpeta = new.carpeta;
    if not found then
      insert into compras_carpetas (carpeta, ruta, estado) values (new.carpeta, regexp_replace(new.ruta, '/[^/]*/[^/]*$', ''), 'Pendiente') on conflict do nothing;
    elsif c.estado = 'Imputada' and c.proyecto_id is not null then
      update compras_facturas set proyecto_id = c.proyecto_id where id = new.factura_id and proyecto_id is null;
    end if;
  end if;
  return new;
end $function$;

drop trigger if exists compras_archivos_imputa on public.compras_archivos;
create trigger compras_archivos_imputa after insert on public.compras_archivos
  for each row execute function public.compras_archivo_imputa();

-- Primera versión de la propagación carpeta → facturas. Sigue en la base de datos, pero ya no la usa
-- ningún trigger: la sustituye compras_imputa_carpetas() de la 033.
create or replace function public.compras_carpeta_propaga()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.estado = 'Imputada' and new.proyecto_id is not null then
    update compras_facturas f set proyecto_id = new.proyecto_id, updated_at = now()
      where f.id in (select a.factura_id from compras_archivos a where a.carpeta = new.carpeta and a.carpeta_tipo = 'Proyecto')
        and (f.proyecto_id is null or f.proyecto_id = old.proyecto_id or tg_op = 'INSERT' and f.proyecto_id is null);
  elsif tg_op = 'UPDATE' and old.estado = 'Imputada' and old.proyecto_id is not null then
    update compras_facturas f set proyecto_id = null, updated_at = now()
      where f.proyecto_id = old.proyecto_id and f.id in (select a.factura_id from compras_archivos a where a.carpeta = new.carpeta and a.carpeta_tipo = 'Proyecto');
  end if;
  return new;
end $function$;
