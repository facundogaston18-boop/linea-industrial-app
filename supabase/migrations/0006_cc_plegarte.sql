-- Cuenta corriente de Línea Industrial en la app de Plegarte, solo para leer.
-- La base llama a la función fn_cc_externa_linea_industrial de la base de Plegarte con una clave
-- que vive solo acá (config_privada, cerrada a la API). La clave NO va en este archivo:
-- se carga aparte con: insert into public.config_privada values ('plegarte_cc_clave', '<clave>');

create extension if not exists http with schema extensions;

create table if not exists public.config_privada (
  clave text primary key,
  valor text not null
);
alter table public.config_privada enable row level security; -- sin políticas
revoke all on public.config_privada from anon, authenticated;

create or replace function public.fn_cc_plegarte()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_clave text;
  r extensions.http_response;
begin
  if not public.es_usuario() then
    raise exception 'Sin acceso';
  end if;
  select valor into v_clave from public.config_privada where clave = 'plegarte_cc_clave';
  if v_clave is null then
    raise exception 'Falta conectar con la app de Plegarte';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
  r := extensions.http((
    'POST',
    'https://ddazxvelbuujiogzyqba.supabase.co/rest/v1/rpc/fn_cc_externa_linea_industrial',
    array[extensions.http_header('apikey', 'sb_publishable_rZJ7eh37PmTdk2IxA4l91A_bA8jG0xm')],
    'application/json',
    jsonb_build_object('p_clave', v_clave)::text
  )::extensions.http_request);
  if r.status <> 200 then
    raise exception 'La app de Plegarte no respondió bien (%)', r.status;
  end if;
  return r.content::jsonb;
end $$;
revoke all on function public.fn_cc_plegarte() from public, anon;
grant execute on function public.fn_cc_plegarte() to authenticated;
