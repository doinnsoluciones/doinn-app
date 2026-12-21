-- Planificación · código «Mutua» (MU) y varias tareas el mismo día (ya ejecutado en Supabase el 17-12-2026)
-- RECONSTRUIDA el 21-12-2026 a partir del esquema en vivo de Supabase: el texto original no se conservó.
-- La numeración sigue el orden de los commits del 17 al 21-12-2026. Es idempotente.

-- 1) Nuevo código MU en la planificación
alter table public.jornadas drop constraint if exists jornadas_codigo_check;
alter table public.jornadas add constraint jornadas_codigo_check
  check (codigo in ('MO','DM','PV','RE','FO','FA','VA','LIC','BA','LB','ND','VI','VV','MU'));

drop policy if exists produccion on public.jornadas;
create policy produccion on public.jornadas for all
  using (mi_perfil() in ('front','encargado','team_leader') and es_produccion(operario_id)
         and codigo in ('MO','DM','VI','VV','FA','RE','FO','ND','LB','MU'))
  with check (mi_perfil() in ('front','encargado','team_leader') and es_produccion(operario_id)
         and codigo in ('MO','DM','VI','VV','FA','RE','FO','ND','LB','MU'));

drop policy if exists propia on public.jornadas;
create policy propia on public.jornadas for all
  using (coalesce(mi_perfil() <> 'lectura', false) and operario_id = mi_operario()
         and (codigo in ('VA','LIC','BA','ND','MU')
              or (mi_perfil() = 'front' and codigo in ('MO','DM','VI','VV','FA','RE','FO','ND','LB','MU'))))
  with check (coalesce(mi_perfil() <> 'lectura', false) and operario_id = mi_operario()
         and (codigo in ('VA','LIC','BA','ND','MU')
              or (mi_perfil() = 'front' and codigo in ('MO','DM','VI','VV','FA','RE','FO','ND','LB','MU'))));

-- 2) Tareas adicionales del día (además de la jornada principal)
create table if not exists public.jornadas_extra (
  id bigint generated always as identity primary key,
  operario_id bigint not null references public.operarios(id) on delete cascade,
  fecha date not null,
  codigo text not null check (codigo in ('MO','DM','VI','VV','FA','RE','FO','MU')),
  proyecto_id bigint references public.proyectos(id) on delete set null,
  nota text,
  autor text,
  actualizado timestamptz not null default now(),
  unique nulls not distinct (operario_id, fecha, codigo, proyecto_id)
);
create index if not exists jornadas_extra_fecha on public.jornadas_extra (fecha);

alter table public.jornadas_extra enable row level security;
grant select, insert, update, delete on public.jornadas_extra to authenticated;

drop policy if exists leer on public.jornadas_extra;
create policy leer on public.jornadas_extra for select to authenticated using (mi_rol() is not null);
drop policy if exists super_todo on public.jornadas_extra;
create policy super_todo on public.jornadas_extra for all to authenticated
  using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');
drop policy if exists produccion on public.jornadas_extra;
create policy produccion on public.jornadas_extra for all
  using (mi_perfil() in ('front','encargado','team_leader') and es_produccion(operario_id))
  with check (mi_perfil() in ('front','encargado','team_leader') and es_produccion(operario_id));
drop policy if exists propia on public.jornadas_extra;
create policy propia on public.jornadas_extra for all
  using (coalesce(mi_perfil() <> 'lectura', false) and operario_id = mi_operario() and (codigo = 'MU' or mi_perfil() = 'front'))
  with check (coalesce(mi_perfil() <> 'lectura', false) and operario_id = mi_operario() and (codigo = 'MU' or mi_perfil() = 'front'));
