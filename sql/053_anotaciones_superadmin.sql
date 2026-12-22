-- Mis tareas (22-12-2026): el SuperAdmin no podía añadir anotaciones.
-- Causa: es_perfil(...) da siempre verdadero al SuperAdmin, así que «not es_perfil('lectura')» lo dejaba fuera.
-- Se rehace solo el permiso de alta, con la lista de perfiles que sí pueden anotar (todos menos Lectura). No toca datos.
drop policy if exists tarea_notas_alta on public.tarea_notas;
create policy tarea_notas_alta on public.tarea_notas for insert to authenticated
  with check (autor_uid = auth.uid()
    and es_perfil(variadic array['superadmin','front','ot','encargado','team_leader','logistica','administracion','operario'])
    and exists (select 1 from public.acuerdos a where a.id = acuerdo_id));
