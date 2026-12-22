-- 052 · Historial de cambios de la Cartera (22-12-2026).
-- Solo AÑADE una tabla y tres disparadores. No cambia ni borra ningún dato existente. Se puede ejecutar más de una vez.
-- Cada vez que se guarda un dato de la Cartera (desde la Cartera, la ficha del proyecto o la sincronización) queda
-- una línea con quién, cuándo, el valor de antes y el de después. También las altas y los proyectos borrados.
-- Contiene importes: solo lo leen Front, Administración y SuperAdmin, igual que la Cartera. Nadie puede editarlo ni borrarlo desde la app.
begin;

create table if not exists public.cartera_historial (
  id bigint generated always as identity primary key,
  proyecto_id bigint not null,            -- sin enlace a «proyectos»: el historial se conserva aunque se borre el proyecto
  codigo text,
  nombre text,
  tipo text not null default 'cambio' check (tipo in ('alta', 'cambio', 'borrado')),
  antes jsonb not null default '{}',      -- solo los campos que cambian
  despues jsonb not null default '{}',
  quien text,
  quien_uid uuid,
  fecha timestamptz not null default now()
);
create index if not exists cartera_historial_proyecto_i on public.cartera_historial (proyecto_id, fecha desc);
create index if not exists cartera_historial_fecha_i on public.cartera_historial (fecha desc);

alter table public.cartera_historial enable row level security;
drop policy if exists cartera_historial_ver on public.cartera_historial;
create policy cartera_historial_ver on public.cartera_historial for select to authenticated
  using (es_perfil(variadic array['superadmin', 'front', 'administracion']));
revoke all on public.cartera_historial from anon, authenticated;
grant select on public.cartera_historial to authenticated;

-- Quién guarda: el nombre del usuario conectado; sin usuario es un proceso automático (sincronización con el Excel)
create or replace function public.cartera_quien() returns text
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 'Proceso automático'
    else coalesce((select coalesce(nullif(trim(p.nombre), ''), p.email) from perfiles p where p.user_id = auth.uid()), 'Usuario') end
$$;

-- Datos del proyecto que se ven en la Cartera
create or replace function public.cartera_hist_proyecto() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  campos text[] := array['evento_inicio', 'evento_fin', 'nombre', 'cliente', 'front_id', 'front_nombre', 'estado_com'];
  o jsonb := '{}'; n jsonb := '{}'; a jsonb := '{}'; d jsonb := '{}'; c text;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  foreach c in array campos loop
    if tg_op <> 'UPDATE' or (o -> c) is distinct from (n -> c) then
      if tg_op <> 'INSERT' then a := a || jsonb_build_object(c, o -> c); end if;
      if tg_op <> 'DELETE' then d := d || jsonb_build_object(c, n -> c); end if;
    end if;
  end loop;
  if tg_op = 'UPDATE' and a = '{}' then return null; end if;
  if tg_op = 'DELETE' then
    a := a || coalesce((select jsonb_build_object('venta', x.venta, 'coste_est', x.coste_est) from proyectos_comercial x where x.proyecto_id = old.id), '{}');
  end if;
  insert into cartera_historial (proyecto_id, codigo, nombre, tipo, antes, despues, quien, quien_uid)
  values (coalesce(n ->> 'id', o ->> 'id')::bigint, coalesce(n ->> 'codigo', o ->> 'codigo'), coalesce(n ->> 'nombre', o ->> 'nombre'),
    case tg_op when 'INSERT' then 'alta' when 'DELETE' then 'borrado' else 'cambio' end, a, d, cartera_quien(), auth.uid());
  if tg_op = 'DELETE' then return old; end if;
  return null;
end $$;

-- Importes: venta y coste estimado
create or replace function public.cartera_hist_importes() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb := '{}'; d jsonb := '{}'; ov numeric; oc numeric; p record;
begin
  if tg_op = 'UPDATE' then ov := old.venta; oc := old.coste_est; end if;
  if ov is distinct from new.venta then a := a || jsonb_build_object('venta', ov); d := d || jsonb_build_object('venta', new.venta); end if;
  if oc is distinct from new.coste_est then a := a || jsonb_build_object('coste_est', oc); d := d || jsonb_build_object('coste_est', new.coste_est); end if;
  if d = '{}' then return null; end if;
  select codigo, nombre into p from proyectos where id = new.proyecto_id;
  insert into cartera_historial (proyecto_id, codigo, nombre, tipo, antes, despues, quien, quien_uid)
  values (new.proyecto_id, p.codigo, p.nombre, 'cambio', a, d, cartera_quien(), auth.uid());
  return null;
end $$;
revoke execute on function public.cartera_quien() from public, anon, authenticated;
revoke execute on function public.cartera_hist_proyecto() from public, anon, authenticated;
revoke execute on function public.cartera_hist_importes() from public, anon, authenticated;

drop trigger if exists zz_cartera_hist on public.proyectos;
create trigger zz_cartera_hist after insert or update on public.proyectos for each row execute function public.cartera_hist_proyecto();
-- El borrado se anota ANTES, cuando los importes todavía existen
drop trigger if exists zz_cartera_hist_borrado on public.proyectos;
create trigger zz_cartera_hist_borrado before delete on public.proyectos for each row execute function public.cartera_hist_proyecto();
drop trigger if exists zz_cartera_hist on public.proyectos_comercial;
create trigger zz_cartera_hist after insert or update on public.proyectos_comercial for each row execute function public.cartera_hist_importes();

commit;
