-- Reunión diaria · ajustes del 16-12-2026 (ya ejecutado en Supabase)
-- 0) Quién dirige la reunión (la cuenta de la sala es compartida)
alter table public.reunion_dia add column if not exists modera text;

-- 1) Asistentes en orden alfabético por nombre de pila
update public.reunion_asistentes set orden = 10 where nombre = 'Alfonso Segura';
update public.reunion_asistentes set orden = 20 where nombre = 'Juan Pedro Belmonte';
update public.reunion_asistentes set orden = 30 where nombre = 'Oscar Lobato';
update public.reunion_asistentes set orden = 40 where nombre = 'Rafa Villar';
update public.reunion_asistentes set orden = 50 where nombre = 'Rubén Escrich';
update public.reunion_asistentes set orden = 60 where nombre = 'Said Harbi';

-- 2) El histórico de asistencia lo ve todo el grupo de la reunión (editar sigue siendo solo hoy; borrar solo superadmin)
drop policy if exists reunion_asistencia_ver on public.reunion_asistencia;
create policy reunion_asistencia_ver on public.reunion_asistencia for select to authenticated
  using (es_perfil(variadic array['superadmin','ot','encargado','team_leader','logistica']));

-- 3) Los acuerdos los puede ver cualquier perfil de la app (pestaña Acuerdos del Panel)
drop policy if exists acuerdos_ver on public.acuerdos;
create policy acuerdos_ver on public.acuerdos for select to authenticated
  using (es_perfil(variadic array['superadmin','front','ot','encargado','team_leader','logistica','administracion','operario','lectura']));
