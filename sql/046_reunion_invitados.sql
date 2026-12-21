-- Pulso de fábrica · invitados y suplentes por reunión; Alfonso Segura pasa a suplente (ya ejecutado en Supabase el 21-12-2026)
-- RECONSTRUIDA el 21-12-2026 a partir del esquema en vivo de Supabase: el texto original no se conservó.
-- La numeración sigue el orden de los commits del 17 al 21-12-2026. Es idempotente.

-- Lista de invitados del día: plantilla de Doinn o nombre escrito a mano
alter table public.reunion_dia add column if not exists invitados jsonb not null default '[]'::jsonb;

-- Alfonso Segura deja de ser fijo
update public.reunion_asistentes set activo = false where nombre = 'Alfonso Segura';
