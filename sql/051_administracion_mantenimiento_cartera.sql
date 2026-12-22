-- 051 · Administración: gestiona Mantenimiento y edita la Cartera.
-- Solo AÑADE permisos al perfil «administracion»: no cambia ni quita los de los demás perfiles y no toca datos.
-- Se puede ejecutar más de una vez.
begin;

-- 1) Mantenimiento: máquinas (editar), actuaciones, documentos y citas ------------------------------------------
drop policy if exists administracion_ver on public.maquinas;
create policy administracion_ver on public.maquinas for select to authenticated using (mi_perfil() = 'administracion');
drop policy if exists administracion_editar on public.maquinas;
create policy administracion_editar on public.maquinas for update to authenticated
  using (mi_perfil() = 'administracion') with check (mi_perfil() = 'administracion');

do $$
declare t text;
begin
  foreach t in array array['mant_actuaciones', 'mant_docs', 'mant_citas'] loop
    execute format('drop policy if exists administracion_ver on public.%I', t);
    execute format('create policy administracion_ver on public.%I for select to authenticated using (mi_perfil() = ''administracion'')', t);
    execute format('drop policy if exists administracion_alta on public.%I', t);
    execute format('create policy administracion_alta on public.%I for insert to authenticated with check (mi_perfil() = ''administracion'')', t);
    execute format('drop policy if exists administracion_editar on public.%I', t);
    execute format('create policy administracion_editar on public.%I for update to authenticated using (mi_perfil() = ''administracion'') with check (mi_perfil() = ''administracion'')', t);
  end loop;
end $$;
-- La app solo permite borrar citas del calendario
drop policy if exists administracion_borrar on public.mant_citas;
create policy administracion_borrar on public.mant_citas for delete to authenticated using (mi_perfil() = 'administracion');

-- Facturas y fotos de mantenimiento (almacén «mantenimiento»)
drop policy if exists mantenimiento_administracion_ver on storage.objects;
create policy mantenimiento_administracion_ver on storage.objects for select to authenticated
  using (bucket_id = 'mantenimiento' and public.mi_perfil() = 'administracion');
drop policy if exists mantenimiento_administracion_alta on storage.objects;
create policy mantenimiento_administracion_alta on storage.objects for insert to authenticated
  with check (bucket_id = 'mantenimiento' and public.mi_perfil() = 'administracion');

-- 2) Cartera: importes y datos comerciales del proyecto ----------------------------------------------------------
drop policy if exists administracion_alta on public.proyectos_comercial;
create policy administracion_alta on public.proyectos_comercial for insert to authenticated with check (mi_perfil() = 'administracion');
drop policy if exists administracion_editar on public.proyectos_comercial;
create policy administracion_editar on public.proyectos_comercial for update to authenticated
  using (mi_perfil() = 'administracion') with check (mi_perfil() = 'administracion');
drop policy if exists administracion_cartera on public.proyectos;
create policy administracion_cartera on public.proyectos for update to authenticated
  using (mi_perfil() = 'administracion') with check (mi_perfil() = 'administracion');

-- En «proyectos», Administración solo cambia los campos de la Cartera; el resto de la ficha sigue siendo de Fronts y OT.
-- «a00_» hace que se compruebe antes que los demás disparadores; los cambios que hagan otros disparadores no se limitan.
create or replace function public.proyectos_solo_cartera() returns trigger
language plpgsql set search_path = public as $$
declare campos text[] := array['evento_inicio', 'evento_fin', 'nombre', 'cliente', 'front_id', 'front_nombre', 'estado_com'];
begin
  if pg_trigger_depth() = 1 and mi_perfil() = 'administracion' and (to_jsonb(new) - campos) is distinct from (to_jsonb(old) - campos) then
    raise exception 'Administración solo puede cambiar en el proyecto los datos de la Cartera' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists a00_solo_cartera on public.proyectos;
create trigger a00_solo_cartera before update on public.proyectos for each row execute function public.proyectos_solo_cartera();

commit;
