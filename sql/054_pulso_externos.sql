-- Pulso de fábrica · asistencia diaria de externos y subcontratas (23-12-2026)
-- Va aparte de reunion_asistencia: aquella es de quienes asisten a la reunión; esta, de quién ha venido a trabajar a fábrica.
-- Mismos permisos: la ve todo el grupo del pulso; se marca, corrige o quita solo la de hoy (el SuperAdmin, cualquier día).
-- Es idempotente y no toca datos existentes.

create table if not exists public.pulso_externos (
  fecha date not null,
  operario_id bigint not null references public.operarios(id) on delete cascade,
  estado text not null check (estado in ('presente', 'tarde', 'ausente')),
  autor text,
  actualizado timestamptz not null default now(),
  primary key (fecha, operario_id)
);

alter table public.pulso_externos enable row level security;

drop policy if exists pulso_externos_ver on public.pulso_externos;
drop policy if exists pulso_externos_alta on public.pulso_externos;
drop policy if exists pulso_externos_editar on public.pulso_externos;
drop policy if exists pulso_externos_borrar on public.pulso_externos;
create policy pulso_externos_ver on public.pulso_externos for select to authenticated
  using (es_perfil(variadic array['superadmin','ot','encargado','team_leader','logistica']));
create policy pulso_externos_alta on public.pulso_externos for insert to authenticated
  with check (es_perfil(variadic array['superadmin']) or (es_perfil(variadic array['ot','encargado','team_leader','logistica']) and fecha = current_date));
create policy pulso_externos_editar on public.pulso_externos for update to authenticated
  using (es_perfil(variadic array['superadmin']) or (es_perfil(variadic array['ot','encargado','team_leader','logistica']) and fecha = current_date))
  with check (es_perfil(variadic array['superadmin']) or (es_perfil(variadic array['ot','encargado','team_leader','logistica']) and fecha = current_date));
create policy pulso_externos_borrar on public.pulso_externos for delete to authenticated
  using (es_perfil(variadic array['superadmin']) or (es_perfil(variadic array['ot','encargado','team_leader','logistica']) and fecha = current_date));
grant select, insert, update, delete on public.pulso_externos to authenticated;
