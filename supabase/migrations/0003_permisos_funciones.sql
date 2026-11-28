-- Las funciones de disparador no se llaman desde la API; las de permisos solo las usan usuarios logueados.
revoke execute on function public.trg_venta_items_total() from public, anon, authenticated;
revoke execute on function public.trg_venta_descuento() from public, anon, authenticated;
revoke execute on function public.trg_compra_items_total() from public, anon, authenticated;
revoke execute on function public.trg_movimiento_contacto() from public, anon, authenticated;
revoke execute on function public.es_usuario() from public, anon;
revoke execute on function public.es_dueno() from public, anon;
grant execute on function public.es_usuario() to authenticated;
grant execute on function public.es_dueno() to authenticated;
revoke execute on function public.fn_transferir(date, bigint, bigint, numeric, text) from public, anon;
grant execute on function public.fn_transferir(date, bigint, bigint, numeric, text) to authenticated;
