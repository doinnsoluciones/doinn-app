-- Acuerdos · cartera de acciones en reserva para activar en el Pulso de fábrica (ya ejecutado en Supabase el 17-12-2026)
-- RECONSTRUIDA el 21-12-2026 a partir del esquema en vivo de Supabase: el texto original no se conservó.
-- La numeración sigue el orden de los commits del 17 al 21-12-2026. Es idempotente.

alter table public.acuerdos drop constraint if exists acuerdos_estado_check;
alter table public.acuerdos add constraint acuerdos_estado_check
  check (estado in ('abierto','hecho','descartado','reserva'));

-- Desde cuándo está la acción en la cartera
alter table public.acuerdos add column if not exists cartera_desde date;
