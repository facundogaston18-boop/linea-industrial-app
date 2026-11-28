-- Alta de usuarios: cualquiera puede crear su cuenta desde el login, pero no ve nada
-- hasta que el dueño lo habilita desde Ajustes.

create or replace function public.fn_usuarios_pendientes()
returns table (user_id uuid, email text, creado timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.es_dueno() then
    raise exception 'Solo el dueño';
  end if;
  return query
    select u.id, u.email::text, u.created_at
      from auth.users u
     where not exists (select 1 from public.usuarios x where x.user_id = u.id)
     order by u.created_at desc;
end $$;

create or replace function public.fn_usuarios_lista()
returns table (user_id uuid, email text, nombre text, rol text, activo boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.es_dueno() then
    raise exception 'Solo el dueño';
  end if;
  return query
    select x.user_id, u.email::text, x.nombre, x.rol, x.activo
      from public.usuarios x join auth.users u on u.id = x.user_id
     order by x.nombre;
end $$;

revoke execute on function public.fn_usuarios_pendientes() from public, anon;
revoke execute on function public.fn_usuarios_lista() from public, anon;
grant execute on function public.fn_usuarios_pendientes() to authenticated;
grant execute on function public.fn_usuarios_lista() to authenticated;
