-- Acuerdos de la reunión diaria: personas implicadas (plantilla o externos), además del responsable
alter table public.acuerdos add column if not exists implicados text[] not null default '{}';
