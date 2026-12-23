-- 055 · Cartera: Administración puede crear oportunidades (botón «+ Oportunidad»).
-- Solo AÑADE un permiso de alta en «proyectos» al perfil «administracion». No toca datos ni los permisos de los demás.
-- El importe (proyectos_comercial) ya lo podía dar de alta desde la 051. Se puede ejecutar más de una vez.
begin;
drop policy if exists administracion_alta on public.proyectos;
create policy administracion_alta on public.proyectos for insert to authenticated with check (mi_perfil() = 'administracion');
commit;
