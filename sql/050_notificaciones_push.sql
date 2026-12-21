-- Notificaciones · fase 2: avisos en el móvil (push web) y preferencias por usuario. 21-12-2026.
-- Solo AÑADE tablas, una columna, funciones y un trigger. No borra ni cambia datos. Es idempotente.
--
-- Cómo funciona:
--  · Cada dispositivo que el usuario activa queda en push_suscripciones (una fila por navegador/móvil).
--  · Al crearse (o sumarse) un aviso, la base de datos llama a la función edge «enviar-push» con el id del aviso.
--  · La función mira las preferencias del destinatario (tipos y horario silencioso) y envía el push a sus dispositivos.
--    Las claves VAPID viven como secretos de la función (las mete Rafa); aquí no hay ninguna clave.

-- 1) Dispositivos suscritos -------------------------------------------------------------------------------------
create table if not exists public.push_suscripciones (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  agente text,
  creada timestamptz not null default now(),
  ultima_ok timestamptz
);
create index if not exists push_suscripciones_user_i on public.push_suscripciones (user_id);
alter table public.push_suscripciones enable row level security;
revoke all on public.push_suscripciones from anon, authenticated;
grant select, delete on public.push_suscripciones to authenticated;
drop policy if exists push_ver on public.push_suscripciones;
create policy push_ver on public.push_suscripciones for select to authenticated using (user_id = auth.uid());
drop policy if exists push_borrar on public.push_suscripciones;
create policy push_borrar on public.push_suscripciones for delete to authenticated using (user_id = auth.uid());

-- Alta de este dispositivo para el usuario conectado (si el navegador ya estaba suscrito con otro usuario, pasa a este)
create or replace function public.push_registrar(p_endpoint text, p_p256dh text, p_auth text, p_agente text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from perfiles where user_id = auth.uid() and aprobado) then
    raise exception 'Sin permiso';
  end if;
  insert into push_suscripciones (user_id, endpoint, p256dh, auth, agente)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_agente, 200))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    agente = excluded.agente, creada = now();
end $$;
revoke execute on function public.push_registrar(text, text, text, text) from public, anon;
grant execute on function public.push_registrar(text, text, text, text) to authenticated;

-- 2) Preferencias por usuario ------------------------------------------------------------------------------------
-- tipos_off: tipos de aviso que NO quiere recibir en el móvil (en la campana siempre aparecen todos).
-- Horario silencioso: sin push entre silencio_desde y silencio_hasta (hora de Madrid); los avisos se quedan en la campana.
create table if not exists public.notif_preferencias (
  user_id uuid primary key default auth.uid(),
  tipos_off text[] not null default '{}',
  silencio boolean not null default true,
  silencio_desde time not null default '20:00',
  silencio_hasta time not null default '07:00',
  actualizada timestamptz not null default now()
);
alter table public.notif_preferencias enable row level security;
revoke all on public.notif_preferencias from anon, authenticated;
grant select, insert, update on public.notif_preferencias to authenticated;
drop policy if exists pref_propias on public.notif_preferencias;
create policy pref_propias on public.notif_preferencias for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 3) Envío: al crearse o sumarse un aviso se llama a la función edge -------------------------------------------
alter table public.notificaciones add column if not exists push_enviada timestamptz;

create extension if not exists pg_net with schema extensions;

create or replace function public.notif_tr_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://obxdnhayuwikczhmjrmu.supabase.co/functions/v1/enviar-push',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000);
  return null;
exception when others then
  raise warning 'notif_tr_push: %', sqlerrm;   -- sin push no se pierde nada: el aviso sigue en la campana
  return null;
end $$;
drop trigger if exists notif_push on public.notificaciones;
create trigger notif_push after insert or update of actualizada on public.notificaciones
  for each row when (new.leida_en is null) execute function public.notif_tr_push();
