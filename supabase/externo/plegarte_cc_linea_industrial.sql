-- BASE DE PLEGARTE (Dash Ventas Plegarte). Lectura de la cuenta corriente de Línea Industrial
-- desde la app de Línea Industrial. No cambia ni borra datos: agrega una tabla de claves
-- (nadie la puede leer desde la app) y una función que SOLO devuelve los movimientos del
-- proveedor Línea Industrial, si la clave coincide. La clave en texto queda solo en la base
-- de Línea Industrial; acá se guarda su huella (sha256).
begin;

create table if not exists public.fin_accesos_externos (
  nombre     text primary key,
  clave_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.fin_accesos_externos enable row level security; -- sin políticas: nadie la lee por la API
revoke all on public.fin_accesos_externos from anon, authenticated;

insert into public.fin_accesos_externos (nombre, clave_hash)
values ('linea_industrial_cc', 'acb4c90c2529a800a4b8301e95d5bf3c23dad825ed3703f9b1c2e94e3c944dc8')
on conflict (nombre) do update set clave_hash = excluded.clave_hash;

create or replace function public.fn_cc_externa_linea_industrial(p_clave text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_prov constant uuid := '52945fc0-fb3e-481e-9dbb-fad26160c86d'; -- fin_proveedores "Linea Industrial"
  v_ok boolean;
begin
  select clave_hash = encode(extensions.digest(coalesce(p_clave, ''), 'sha256'), 'hex') into v_ok
    from public.fin_accesos_externos where nombre = 'linea_industrial_cc';
  if not coalesce(v_ok, false) then
    raise exception 'Acceso no autorizado';
  end if;
  return jsonb_build_object(
    'saldo', (select coalesce(sum(coalesce(debe, 0) - coalesce(haber, 0)), 0) from public.fin_cuenta_corriente where proveedor_id = v_prov),
    'actualizado', now(),
    'movimientos', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', fecha, 'concepto', concepto, 'debe', coalesce(debe, 0), 'haber', coalesce(haber, 0)) order by fecha, created_at)
        from public.fin_cuenta_corriente where proveedor_id = v_prov), '[]'::jsonb)
  );
end $$;
revoke all on function public.fn_cc_externa_linea_industrial(text) from public;
grant execute on function public.fn_cc_externa_linea_industrial(text) to anon, authenticated;

-- Controles: frenan sin grabar si algo no da.
do $$
declare r jsonb; n int; s numeric; s_real numeric; n_real int; fallo boolean := false;
begin
  select count(*), sum(coalesce(debe,0)-coalesce(haber,0)) into n_real, s_real
    from public.fin_cuenta_corriente where proveedor_id = '52945fc0-fb3e-481e-9dbb-fad26160c86d';
  if not exists (select 1 from public.fin_proveedores where id = '52945fc0-fb3e-481e-9dbb-fad26160c86d' and nombre ilike 'linea industrial%') then
    raise exception 'FRENO: el proveedor Linea Industrial no está con ese id';
  end if;
  set local role anon;
  r := public.fn_cc_externa_linea_industrial('__CLAVE__');
  reset role;
  n := jsonb_array_length(r->'movimientos'); s := (r->>'saldo')::numeric;
  if n <> n_real or s <> s_real then raise exception 'FRENO: la función devuelve % movs y saldo %, la tabla tiene % y %', n, s, n_real, s_real; end if;
  begin
    set local role anon;
    perform public.fn_cc_externa_linea_industrial('clave-equivocada');
    fallo := false;
  exception when others then fallo := true;
  end;
  reset role;
  if not fallo then raise exception 'FRENO: con una clave equivocada no frenó'; end if;
  begin
    set local role anon;
    perform 1 from public.fin_accesos_externos;
    fallo := false;
  exception when others then fallo := true;
  end;
  reset role;
  if not fallo then raise exception 'FRENO: anon puede leer la tabla de claves'; end if;
  raise notice 'INFORME: % movimientos, saldo % (negativo = Línea Industrial le debe a Plegarte). Clave equivocada: frena. Tabla de claves: cerrada.', n, s;
  if __MODO_PRUEBA__ then
    raise exception 'PRUEBA OK (no se grabó nada): % movimientos, saldo %. Clave equivocada frena; tabla de claves cerrada.', n, s;
  end if;
end $$;

commit;
