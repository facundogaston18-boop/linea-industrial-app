-- Dos listas de precios: la general (clientes) y la especial (Plegarte).
-- Cada cliente tiene su lista; al elegir un producto en la venta se trae el precio de esa lista.

alter table public.productos add column precio_especial numeric(14,2); -- null = usa el de la lista general
alter table public.contactos add column lista_precios text not null default 'general'
  check (lista_precios in ('general', 'especial'));

update public.contactos set lista_precios = 'especial' where nombre ilike 'plegarte%';
update public.productos set precio_especial = 48000 where nombre = 'Mesa de luz Viena';

-- Aumento por lista: 'general', 'especial' o 'ambas'.
drop function if exists public.fn_productos_aumentar(numeric, text);
create or replace function public.fn_productos_aumentar(p_porcentaje numeric, p_categoria text default null, p_lista text default 'ambas')
returns int language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  if p_lista not in ('general', 'especial', 'ambas') then
    raise exception 'Lista inválida: %', p_lista;
  end if;
  update public.productos
     set precio = case when p_lista in ('general', 'ambas') and precio is not null
                       then round(precio * (1 + p_porcentaje / 100) / 100) * 100 else precio end,
         precio_especial = case when p_lista in ('especial', 'ambas') and precio_especial is not null
                       then round(precio_especial * (1 + p_porcentaje / 100) / 100) * 100 else precio_especial end
   where activo and (p_categoria is null or categoria = p_categoria)
     and ((p_lista in ('general', 'ambas') and precio is not null)
       or (p_lista in ('especial', 'ambas') and precio_especial is not null));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.fn_productos_aumentar(numeric, text, text) from public, anon;
grant execute on function public.fn_productos_aumentar(numeric, text, text) to authenticated;
