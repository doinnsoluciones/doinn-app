-- Notificaciones · fase 1: avisos dentro de la app (campana de la cabecera). 21-12-2026.
-- Solo AÑADE una tabla, una cola interna, funciones, triggers y dos tareas programadas. No borra ni cambia datos. Es idempotente.
--
-- Los avisos los genera la base de datos (no la pantalla), así también salen cuando el cambio llega del Excel.
-- Reglas anti-ruido:
--  · Solo se avisa al afectado directo, nunca a todos.
--  · No se avisa a quien hace el cambio.
--  · Varios cambios seguidos sobre la misma persona y asunto en 10 minutos se suman en un único aviso.
--  · Planificación: los cambios se juntan en una cola y se revisan pasado 1 minuto sin cambios nuevos; si el día queda
--    igual que estaba (p. ej. la sincronización borra y vuelve a escribir lo mismo) no se avisa. Un aviso por persona.
--  · Las personas sin usuario en Roubo (o sin ficha vinculada) no generan avisos ni errores.

-- 1) Tabla de avisos ---------------------------------------------------------------------------------------------
create table if not exists public.notificaciones (
  id bigint generated always as identity primary key,
  destinatario uuid not null,                 -- usuario (perfiles.user_id)
  tipo text not null,                         -- asignacion · planificacion · acuerdo · tarea · vence · incidencia · proyecto
  titulo text not null,
  texto text,
  enlace text,                                -- hash de la app, p. ej. #/p/123
  proyecto_id bigint references public.proyectos(id) on delete set null,
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now(),
  leida_en timestamptz,
  origen text not null default 'app' check (origen in ('app', 'excel', 'sistema')),
  autor text,
  clave text,                                 -- para agrupar avisos del mismo asunto
  veces int not null default 1,
  datos jsonb not null default '{}'
);
create index if not exists notificaciones_dest_i on public.notificaciones (destinatario, leida_en, actualizada desc);
create index if not exists notificaciones_clave_i on public.notificaciones (destinatario, clave, actualizada desc);

alter table public.notificaciones enable row level security;
revoke all on public.notificaciones from anon, authenticated;
grant select on public.notificaciones to authenticated;
grant update (leida_en) on public.notificaciones to authenticated;

drop policy if exists notif_ver on public.notificaciones;
create policy notif_ver on public.notificaciones for select to authenticated
  using (destinatario = auth.uid() or coalesce(mi_rol() = 'superadmin', false));
drop policy if exists notif_leer on public.notificaciones;
create policy notif_leer on public.notificaciones for update to authenticated
  using (destinatario = auth.uid()) with check (destinatario = auth.uid());

-- Tiempo real (la campana se actualiza sola). Si ya estaba en la publicación, no hace nada.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notificaciones') then
    execute 'alter publication supabase_realtime add table public.notificaciones';
  end if;
end $$;

-- 2) A quién se avisa ---------------------------------------------------------------------------------------------
-- Usuario de una ficha de planificación (operarios.id). Sin usuario aprobado → ninguno.
create or replace function public.notif_uid_operario(op bigint) returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.user_id from perfiles p where op is not null and p.operario_id = op and p.aprobado
$$;

-- Usuario por nombre («Nombre Apellido», como en Mis tareas). Si solo se escribe el nombre de pila,
-- se acepta únicamente cuando hay una sola persona con ese nombre (si no, no se avisa a nadie: mejor que a quien no es).
create or replace function public.notif_uid_nombre(n text) returns setof uuid
language sql stable security definer set search_path = public as $$
  with u as (
    select p.user_id, tarea_clave(p.nombre) k from perfiles p where p.aprobado
    union
    select p.user_id, tarea_clave(o.nombre) from perfiles p join operarios o on o.id = p.operario_id where p.aprobado
  ), q as (select tarea_clave(n) k),
  exacto as (select distinct u.user_id from u, q where q.k is not null and u.k = q.k),
  pila as (select distinct u.user_id from u, q where q.k is not null and position(' ' in q.k) = 0 and split_part(u.k, ' ', 1) = q.k)
  select user_id from exacto
  union all
  select user_id from pila where not exists (select 1 from exacto) and (select count(*) from pila) = 1
$$;

-- Nombre de quien hace el cambio (para «autor»)
create or replace function public.notif_autor() returns text
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 'Excel de planificación'
              else coalesce((select coalesce(nullif(p.nombre, ''), p.email) from perfiles p where p.user_id = auth.uid()), 'Roubo') end
$$;

create or replace function public.notif_fecha(d date) returns text language sql immutable as $$ select to_char(d, 'DD/MM') $$;

-- 3) Crear (o sumar a) un aviso -----------------------------------------------------------------------------------
-- Si el destinatario tiene un aviso SIN LEER con la misma clave de hace menos de 10 minutos, se actualiza ese
-- (veces + 1, texto nuevo, datos sumados) en lugar de crear otro.
create or replace function public.notificar(
  p_dest uuid, p_tipo text, p_titulo text, p_texto text, p_enlace text, p_proyecto bigint,
  p_clave text default null, p_datos jsonb default '{}', p_origen text default null, p_autor text default null, p_actor uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := coalesce(p_actor, auth.uid());
  v_origen text := coalesce(p_origen, case when auth.uid() is null then 'excel' else 'app' end);
  v_id bigint;
begin
  if p_dest is null or p_dest = v_actor then return; end if;
  if not exists (select 1 from perfiles where user_id = p_dest and aprobado) then return; end if;
  if p_clave is not null then
    select id into v_id from notificaciones
     where destinatario = p_dest and clave = p_clave and leida_en is null and actualizada > now() - interval '10 minutes'
     order by actualizada desc limit 1;
  end if;
  if v_id is not null then
    update notificaciones set titulo = case when tipo = 'asignacion' and titulo like 'Te han asignado%' and p_titulo like 'Cambia tu asignación%' then titulo else p_titulo end, texto = p_texto, enlace = coalesce(p_enlace, enlace),
           veces = veces + 1, datos = datos || coalesce(p_datos, '{}'), actualizada = now(),
           autor = coalesce(p_autor, notif_autor())
     where id = v_id;
  else
    insert into notificaciones (destinatario, tipo, titulo, texto, enlace, proyecto_id, origen, autor, clave, datos)
    values (p_dest, p_tipo, p_titulo, p_texto, p_enlace, p_proyecto, v_origen, coalesce(p_autor, notif_autor()), p_clave, coalesce(p_datos, '{}'));
  end if;
exception when others then
  -- Un aviso nunca debe impedir guardar el cambio que lo provoca
  raise warning 'notificar: %', sqlerrm;
end $$;

create or replace function public.notif_nombre_proyecto(pid bigint) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(p.nombre, ''), p.codigo, 'proyecto') from proyectos p where p.id = pid
$$;

-- 4) Asignación a proyecto o montaje (tabla asignaciones) ---------------------------------------------------------
create or replace function public.notif_tr_asignaciones() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; u uuid; pn text; tit text; tx text;
begin
  if tg_op = 'UPDATE' and new.operario_id is not distinct from old.operario_id and new.proyecto_id is not distinct from old.proyecto_id
     and new.fase is not distinct from old.fase and new.fecha_inicio is not distinct from old.fecha_inicio and new.fecha_fin is not distinct from old.fecha_fin then
    return null;
  end if;
  -- Si cambia de persona, se avisa a la que sale y a la que entra
  if tg_op in ('DELETE', 'UPDATE') and (tg_op = 'DELETE' or new.operario_id is distinct from old.operario_id or new.proyecto_id is distinct from old.proyecto_id) then
    r := old;
    if coalesce(r.fecha_fin, r.fecha_inicio, current_date) >= current_date then
      pn := notif_nombre_proyecto(r.proyecto_id);
      for u in select notif_uid_operario(r.operario_id) loop
        perform notificar(u, 'asignacion', 'Ya no estás asignado a ' || pn,
          coalesce(r.fase, 'Fase') || coalesce(' · ' || notif_fecha(r.fecha_inicio), '') || coalesce(' a ' || notif_fecha(r.fecha_fin), ''),
          '#/p/' || r.proyecto_id, r.proyecto_id, 'asig:' || r.proyecto_id);
      end loop;
    end if;
    if tg_op = 'DELETE' then return null; end if;
  end if;
  r := new;
  if coalesce(r.fecha_fin, r.fecha_inicio, current_date) < current_date then return null; end if;
  pn := notif_nombre_proyecto(r.proyecto_id);
  tit := case when tg_op = 'INSERT' or new.operario_id is distinct from old.operario_id or new.proyecto_id is distinct from old.proyecto_id
              then 'Te han asignado a ' || pn else 'Cambia tu asignación en ' || pn end;
  tx := coalesce(r.fase, 'Fase') || coalesce(' · del ' || notif_fecha(r.fecha_inicio), '') || coalesce(' al ' || notif_fecha(r.fecha_fin), '');
  for u in select notif_uid_operario(r.operario_id) loop
    perform notificar(u, 'asignacion', tit, tx, '#/p/' || r.proyecto_id, r.proyecto_id, 'asig:' || r.proyecto_id);
  end loop;
  return null;
end $$;
drop trigger if exists notif_asignaciones on public.asignaciones;
create trigger notif_asignaciones after insert or update or delete on public.asignaciones
  for each row execute function public.notif_tr_asignaciones();

-- 5) Cambios en la planificación (jornadas y jornadas_extra) -----------------------------------------------------
-- Cola interna: guarda cómo estaba cada día ANTES del primer cambio. Cada minuto se compara con cómo ha quedado.
create table if not exists public.notif_cola_plan (
  operario_id bigint not null,
  fecha date not null,
  antes text,
  actor uuid,
  origen text not null default 'app',
  autor text,
  primera timestamptz not null default now(),
  ultima timestamptz not null default now(),
  primary key (operario_id, fecha)
);
alter table public.notif_cola_plan enable row level security;   -- sin políticas: nadie la lee desde la app
revoke all on public.notif_cola_plan from anon, authenticated;

-- Cómo está un día de una persona (jornada principal + tareas adicionales), en una línea comparable
create or replace function public.notif_estado_dia(op bigint, d date) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(string_agg(x, ' + ' order by o, x), '')
  from (
    select 0 o, j.codigo || coalesce(':' || j.proyecto_id, '') x from jornadas j where j.operario_id = op and j.fecha = d
    union all
    select 1, e.codigo || coalesce(':' || e.proyecto_id, '') from jornadas_extra e where e.operario_id = op and e.fecha = d
  ) s
$$;

create or replace function public.notif_tr_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare op bigint; d date;
begin
  op := case when tg_op = 'DELETE' then old.operario_id else new.operario_id end;
  d  := case when tg_op = 'DELETE' then old.fecha else new.fecha end;
  -- Cambio de persona o de fecha en una misma fila: se apuntan los dos días
  if tg_op = 'UPDATE' and (old.operario_id <> new.operario_id or old.fecha <> new.fecha) and old.fecha >= current_date then
    insert into notif_cola_plan (operario_id, fecha, antes, actor, origen, autor)
    values (old.operario_id, old.fecha, notif_estado_dia(old.operario_id, old.fecha), auth.uid(), case when auth.uid() is null then 'excel' else 'app' end, notif_autor())
    on conflict (operario_id, fecha) do update set ultima = now(), actor = excluded.actor, origen = excluded.origen, autor = excluded.autor;
  end if;
  if d < current_date or not exists (select 1 from perfiles p where p.operario_id = op and p.aprobado) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- Trigger BEFORE: aquí la tabla aún tiene el estado anterior
  insert into notif_cola_plan (operario_id, fecha, antes, actor, origen, autor)
  values (op, d, notif_estado_dia(op, d), auth.uid(), case when auth.uid() is null then 'excel' else 'app' end, notif_autor())
  on conflict (operario_id, fecha) do update set ultima = now(), actor = excluded.actor, origen = excluded.origen, autor = excluded.autor;
  return case when tg_op = 'DELETE' then old else new end;
exception when others then
  raise warning 'notif_tr_plan: %', sqlerrm;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists notif_jornadas on public.jornadas;
create trigger notif_jornadas before insert or update or delete on public.jornadas
  for each row execute function public.notif_tr_plan();
drop trigger if exists notif_jornadas_extra on public.jornadas_extra;
create trigger notif_jornadas_extra before insert or update or delete on public.jornadas_extra
  for each row execute function public.notif_tr_plan();

-- Texto corto de un código de planificación
create or replace function public.notif_codigo(c text) returns text language sql immutable as $$
  select case c when 'MO' then 'Montaje' when 'DM' then 'Desmontaje' when 'PV' then 'Previsión' when 'FA' then 'Fábrica'
    when 'RE' then 'Reunión / visita' when 'FO' then 'Formación' when 'VA' then 'Vacaciones' when 'LIC' then 'Licencia'
    when 'BA' then 'Baja' when 'MU' then 'Mutua' when 'ND' then 'No disponible' when 'LB' then 'Libre'
    when 'VI' then 'Viaje ida' when 'VV' then 'Viaje vuelta' when 'SJ' then 'Ausencia sin justificar' else c end
$$;

-- Procesa la cola: personas sin cambios en el último minuto → un aviso con los días que de verdad han cambiado
create or replace function public.notif_procesa_plan() returns int
language plpgsql security definer set search_path = public as $$
declare g record; dias date[]; todos date[]; d1 date; d2 date; n int; tx text; jj record; hechos int := 0; u uuid;
begin
  for g in
    select c.operario_id from notif_cola_plan c group by c.operario_id
    having max(c.ultima) < now() - interval '1 minute'
  loop
    select array_agg(c.fecha order by c.fecha) into dias
      from notif_cola_plan c where c.operario_id = g.operario_id and c.antes is distinct from notif_estado_dia(c.operario_id, c.fecha);
    if dias is not null then
      for u in select notif_uid_operario(g.operario_id) loop
        -- No se avisa si todos los cambios los hizo la propia persona
        continue when not exists (select 1 from notif_cola_plan c where c.operario_id = g.operario_id and c.fecha = any(dias) and c.actor is distinct from u);
        -- Si ya tiene un aviso de planificación sin leer de hace menos de 10 minutos, se suman los días
        select array_agg(distinct x order by x) into todos from (
          select unnest(dias) x
          union
          select (jsonb_array_elements_text(n.datos -> 'dias'))::date from notificaciones n
           where n.destinatario = u and n.clave = 'plan' and n.leida_en is null and n.actualizada > now() - interval '10 minutes'
        ) s;
        n := array_length(todos, 1); d1 := todos[1]; d2 := todos[n];
        if n = 1 then
          select j.codigo, j.proyecto_id into jj from jornadas j where j.operario_id = g.operario_id and j.fecha = d1;
          tx := notif_fecha(d1) || ': ' || case when jj.codigo is null then 'sin marcar'
                 else notif_codigo(jj.codigo) || coalesce(' · ' || notif_nombre_proyecto(jj.proyecto_id), '') end;
        else
          tx := n || ' días cambiados, del ' || notif_fecha(d1) || ' al ' || notif_fecha(d2);
        end if;
        perform notificar(u, 'planificacion', 'Cambios en tu planificación', tx, '#/plan/personal/' || d1, null, 'plan',
          jsonb_build_object('dias', to_jsonb(todos)),
          (select c.origen from notif_cola_plan c where c.operario_id = g.operario_id order by c.ultima desc limit 1),
          (select c.autor from notif_cola_plan c where c.operario_id = g.operario_id order by c.ultima desc limit 1),
          '00000000-0000-0000-0000-000000000000');
        hechos := hechos + 1;
      end loop;
    end if;
    delete from notif_cola_plan c where c.operario_id = g.operario_id;
  end loop;
  return hechos;
end $$;

-- 6) Acuerdos del Pulso y tareas de «Mis tareas» ----------------------------------------------------------------
create or replace function public.notif_tr_acuerdos() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid; tarea boolean := new.origen = 'personal'; tit text;
begin
  if new.responsable is null or new.estado <> 'abierto' then return null; end if;
  if tg_op = 'UPDATE' and tarea_clave(new.responsable) is not distinct from tarea_clave(old.responsable)
     and old.estado = 'abierto' then return null; end if;   -- solo si cambia el responsable o se activa
  tit := case when tarea then 'Nueva tarea a tu nombre' else 'Nuevo acuerdo a tu nombre' end;
  for u in select notif_uid_nombre(new.responsable) loop
    perform notificar(u, case when tarea then 'tarea' else 'acuerdo' end, tit,
      left(new.texto, 140) || coalesce(' · para el ' || notif_fecha(new.fecha_limite), ''),
      '#/tareas', new.proyecto_id, 'acu:' || new.id);
  end loop;
  return null;
end $$;
drop trigger if exists notif_acuerdos on public.acuerdos;
create trigger notif_acuerdos after insert or update on public.acuerdos
  for each row execute function public.notif_tr_acuerdos();

-- Acuerdos y tareas que vencen mañana (tarea diaria). Un solo aviso por acuerdo y día.
create or replace function public.notif_vencen_manana() returns int
language plpgsql security definer set search_path = public as $$
declare a record; u uuid; n int := 0; manana date := (now() at time zone 'Europe/Madrid')::date + 1;
begin
  for a in select * from acuerdos where estado = 'abierto' and responsable is not null and fecha_limite = manana loop
    for u in select notif_uid_nombre(a.responsable) loop
      if not exists (select 1 from notificaciones where destinatario = u and clave = 'vence:' || a.id || ':' || manana) then
        perform notificar(u, 'vence', case when a.origen = 'personal' then 'Tarea que vence mañana' else 'Acuerdo que vence mañana' end,
          left(a.texto, 140), '#/tareas', a.proyecto_id, 'vence:' || a.id || ':' || manana, '{}', 'sistema', 'Roubo',
          '00000000-0000-0000-0000-000000000000');
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;

-- 7) Incidencias: a quien le toca resolverla (campo «Avisar a») -------------------------------------------------
create or replace function public.notif_tr_incidencias() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid; pn text;
begin
  if coalesce(new.registro, '') = 'excel' or coalesce(new.resuelta, false) or new.para is null then return null; end if;
  if tg_op = 'UPDATE' and new.para is not distinct from old.para then return null; end if;
  pn := coalesce(notif_nombre_proyecto(new.proyecto_id), new.proyecto_nombre);
  for u in
    select p.user_id from perfiles p join proyectos pr on pr.front_id = p.operario_id
     where new.para = 'Front' and pr.id = new.proyecto_id and p.aprobado
    union
    select p.user_id from perfiles p left join operarios o on o.id = p.operario_id
     where new.para = 'Oficina técnica' and p.aprobado and (p.perfil = 'ot' or o.grupo = 'OT')
    union
    select p.user_id from perfiles p where new.para = 'Taller' and p.aprobado and p.perfil in ('encargado', 'team_leader')
  loop
    perform notificar(u, 'incidencia', 'Incidencia para resolver' || coalesce(' · ' || pn, ''), left(new.texto, 140),
      case when new.proyecto_id is not null then '#/p/' || new.proyecto_id else '#/incidencias' end, new.proyecto_id, 'inc:' || new.id);
  end loop;
  return null;
end $$;
drop trigger if exists notif_incidencias on public.incidencias;
create trigger notif_incidencias after insert or update on public.incidencias
  for each row execute function public.notif_tr_incidencias();

-- 8) Proyecto confirmado o cancelado → su Front -----------------------------------------------------------------
create or replace function public.notif_tr_proyectos() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if new.estado_com not in ('Confirmado', 'Cancelado') then return null; end if;
  if tg_op = 'UPDATE' and new.estado_com is not distinct from old.estado_com then return null; end if;
  for u in select notif_uid_operario(new.front_id) loop
    perform notificar(u, 'proyecto', 'Proyecto ' || lower(new.estado_com) || ': ' || coalesce(nullif(new.nombre, ''), new.codigo, ''),
      coalesce(new.codigo, '') || coalesce(' · ' || new.cliente, ''), '#/p/' || new.id, new.id, 'proy:' || new.id);
  end loop;
  return null;
end $$;
drop trigger if exists notif_proyectos on public.proyectos;
create trigger notif_proyectos after insert or update of estado_com on public.proyectos
  for each row execute function public.notif_tr_proyectos();

-- Las funciones internas no se pueden llamar desde la app
revoke execute on function public.notificar(uuid, text, text, text, text, bigint, text, jsonb, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.notif_procesa_plan() from public, anon, authenticated;
revoke execute on function public.notif_vencen_manana() from public, anon, authenticated;
revoke execute on function public.notif_uid_operario(bigint) from public, anon, authenticated;
revoke execute on function public.notif_uid_nombre(text) from public, anon, authenticated;
revoke execute on function public.notif_estado_dia(bigint, date) from public, anon, authenticated;
revoke execute on function public.notif_nombre_proyecto(bigint) from public, anon, authenticated;

-- 9) Tareas programadas (pg_cron, gratis en Supabase) ----------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
-- Cola de planificación: cada minuto
select cron.schedule('notif-planificacion', '* * * * *', $$select public.notif_procesa_plan()$$);
-- Vencen mañana: a las 06:00 UTC (07:00 en invierno y 08:00 en verano, hora de Madrid)
select cron.schedule('notif-vencen-manana', '0 6 * * *', $$select public.notif_vencen_manana()$$);
