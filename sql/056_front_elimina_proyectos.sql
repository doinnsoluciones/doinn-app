-- 056 · Los Front pueden eliminar proyectos (botón «Eliminar» de la ficha).
-- Solo AÑADE un permiso de borrado en «proyectos» al perfil «front». No toca datos ni los permisos de los demás.
-- El SuperAdmin ya podía. Cada borrado queda anotado en cartera_historial (052). Se puede ejecutar más de una vez.
begin;
drop policy if exists front_borrar on public.proyectos;
create policy front_borrar on public.proyectos for delete to authenticated using (mi_perfil() = 'front');
commit;
