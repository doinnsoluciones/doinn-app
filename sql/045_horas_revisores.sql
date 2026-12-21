-- Horas extra · cada revisor ve y edita solo a sus personas (ya ejecutado en Supabase el 17-12-2026)
-- RECONSTRUIDA el 21-12-2026 a partir del esquema en vivo de Supabase: el texto original no se conservó.
-- La numeración sigue el orden de los commits del 17 al 21-12-2026. Es idempotente.
-- Un revisor revisa un grupo entero (grupo) o una persona concreta (operario_id), nunca las dos cosas.

create table if not exists public.horas_revisores (
  id bigint generated always as identity primary key,
  revisor_id bigint not null references public.operarios(id) on delete cascade,
  grupo text,
  operario_id bigint references public.operarios(id) on delete cascade,
  check ((grupo is null) <> (operario_id is null))
);

alter table public.horas_revisores enable row level security;
grant select, insert, update, delete on public.horas_revisores to authenticated;

drop policy if exists leer on public.horas_revisores;
create policy leer on public.horas_revisores for select to authenticated using (mi_rol() is not null);
drop policy if exists super_todo on public.horas_revisores;
create policy super_todo on public.horas_revisores for all to authenticated
  using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');

create or replace function public.revisa_horas(op bigint)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(mi_rol() = 'superadmin', false) or exists (
    select 1 from horas_revisores r
    where r.revisor_id = mi_operario()
      and (r.operario_id = op or r.grupo = (select o.grupo from operarios o where o.id = op)))
$function$;
grant execute on function public.revisa_horas(bigint) to authenticated;

drop policy if exists he_revisor on public.horas_extra;
create policy he_revisor on public.horas_extra for all to authenticated
  using (revisa_horas(operario_id)) with check (revisa_horas(operario_id));

-- Revisores: Óscar Lobato y Said Harbi (Taller y Externos); Rubén Escrich (Alfonso Segura y Marco Sanez)
insert into public.horas_revisores (revisor_id, grupo, operario_id)
select rv.id, v.grupo, o.id
from (values ('Oscar Lobato','Taller',null), ('Oscar Lobato','Externos',null),
             ('Said Harbi','Taller',null), ('Said Harbi','Externos',null),
             ('Rubén Escrich',null,'Alfonso Segura'), ('Rubén Escrich',null,'Marco Sanez')) v(revisor, grupo, persona)
join public.operarios rv on rv.nombre = v.revisor
left join public.operarios o on o.nombre = v.persona
where not exists (select 1 from public.horas_revisores h
                  where h.revisor_id = rv.id and h.grupo is not distinct from v.grupo
                    and h.operario_id is not distinct from o.id);
