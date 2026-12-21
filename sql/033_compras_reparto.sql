-- Compras · reparto de facturas entre proyectos e imputación automática por carpetas (ya ejecutado en Supabase)
-- RECONSTRUIDA el 21-12-2026 a partir del esquema en vivo de Supabase: el texto original no se conservó.
-- Rafa confirma que la 032 y la 033 eran Compras › Imputación; el reparto entre las dos es una deducción. Es idempotente.
-- Una factura en una sola carpeta imputada va entera a ese proyecto; si está en varias, se reparte a partes iguales.
-- Lo imputado a mano (factura o reparto manual) no se toca.

alter table public.compras_facturas add column if not exists imputacion text;  -- 'carpeta' | 'manual' | null

create table if not exists public.compras_reparto (
  factura_id bigint not null references public.compras_facturas(id) on delete cascade,
  proyecto_id bigint not null references public.proyectos(id) on delete cascade,
  importe numeric not null,
  origen text not null default 'carpeta' check (origen in ('carpeta','manual')),
  primary key (factura_id, proyecto_id)
);

alter table public.compras_reparto enable row level security;
grant select, insert, update, delete on public.compras_reparto to authenticated;

drop policy if exists compras_reparto_ver on public.compras_reparto;
create policy compras_reparto_ver on public.compras_reparto for select to authenticated
  using (es_perfil(variadic array['front','administracion']));
drop policy if exists compras_reparto_editar on public.compras_reparto;
create policy compras_reparto_editar on public.compras_reparto for all to authenticated
  using (es_perfil(variadic array['administracion'])) with check (es_perfil(variadic array['administracion']));

-- Si alguien cambia el proyecto de una factura a mano, queda marcada como imputación manual
create or replace function public.compras_factura_manual()
 returns trigger
 language plpgsql
as $function$
begin
  if new.proyecto_id is distinct from old.proyecto_id and coalesce(current_setting('doinn.imputa', true), '0') <> '1' then new.imputacion := case when new.proyecto_id is null then null else 'manual' end; end if;
  return new;
end $function$;

drop trigger if exists compras_facturas_manual on public.compras_facturas;
create trigger compras_facturas_manual before update of proyecto_id on public.compras_facturas
  for each row execute function public.compras_factura_manual();

create or replace function public.compras_imputa_carpetas()
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  perform set_config('doinn.imputa', '1', true);
  -- Proyectos de cada factura según las carpetas imputadas en las que está guardada
  create temp table if not exists _imp (factura_id bigint, proyecto_id bigint) on commit drop;
  truncate _imp;
  insert into _imp select distinct a.factura_id, c.proyecto_id
    from compras_archivos a join compras_carpetas c on c.carpeta = a.carpeta
    where a.carpeta_tipo = 'Proyecto' and c.estado = 'Imputada' and c.proyecto_id is not null;
  -- Fuera: facturas con reparto manual o imputadas a mano
  delete from _imp i where exists (select 1 from compras_reparto r where r.factura_id = i.factura_id and r.origen = 'manual')
    or exists (select 1 from compras_facturas f where f.id = i.factura_id and f.imputacion = 'manual');
  -- Repartos automáticos que ya no proceden
  delete from compras_reparto r where r.origen = 'carpeta'
    and not exists (select 1 from _imp i where i.factura_id = r.factura_id and i.proyecto_id = r.proyecto_id and (select count(*) from _imp j where j.factura_id = r.factura_id) > 1);
  -- Un solo proyecto → la factura va entera a ese proyecto
  update compras_facturas f set proyecto_id = s.proyecto_id, imputacion = 'carpeta'
    from (select factura_id, min(proyecto_id) proyecto_id from _imp group by factura_id having count(*) = 1) s
    where f.id = s.factura_id and (f.proyecto_id is distinct from s.proyecto_id or f.imputacion is distinct from 'carpeta');
  -- Varios proyectos → reparto a partes iguales; el último se queda el redondeo
  update compras_facturas f set proyecto_id = null, imputacion = 'carpeta'
    where f.id in (select factura_id from _imp group by factura_id having count(*) > 1) and (f.proyecto_id is not null or f.imputacion is distinct from 'carpeta');
  delete from compras_reparto r where r.origen = 'carpeta' and r.factura_id in (select factura_id from _imp group by factura_id having count(*) > 1);
  insert into compras_reparto (factura_id, proyecto_id, importe, origen)
    select x.factura_id, x.proyecto_id,
           case when x.rn = x.n then coalesce(x.base,0) - round(coalesce(x.base,0) / x.n, 2) * (x.n - 1) else round(coalesce(x.base,0) / x.n, 2) end, 'carpeta'
    from (select i.factura_id, i.proyecto_id, f.base, count(*) over (partition by i.factura_id) n, row_number() over (partition by i.factura_id order by i.proyecto_id) rn
          from _imp i join compras_facturas f on f.id = i.factura_id) x
    where x.n > 1;
  -- Facturas que estaban imputadas por carpeta y su carpeta ya no está imputada
  update compras_facturas f set proyecto_id = null, imputacion = null
    where f.imputacion = 'carpeta' and not exists (select 1 from _imp i where i.factura_id = f.id);
  perform set_config('doinn.imputa', '0', true);
end $function$;
grant execute on function public.compras_imputa_carpetas() to authenticated;

create or replace function public.compras_imputa_tg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin perform compras_imputa_carpetas(); return null; end $function$;

drop trigger if exists compras_carpetas_imputa on public.compras_carpetas;
create trigger compras_carpetas_imputa after insert or delete or update on public.compras_carpetas
  for each statement execute function public.compras_imputa_tg();
drop trigger if exists compras_archivos_imputa_st on public.compras_archivos;
create trigger compras_archivos_imputa_st after insert on public.compras_archivos
  for each statement execute function public.compras_imputa_tg();
