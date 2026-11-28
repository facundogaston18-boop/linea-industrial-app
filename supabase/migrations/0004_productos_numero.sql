-- Lista de productos (con precio por unidad, metro lineal o m²) y número de venta editable
-- para poder cargar ventas anteriores con su número original.

create table public.productos (
  id         bigint generated always as identity primary key,
  nombre     text not null unique,
  categoria  text not null default 'Hogar',
  unidad     text not null default 'unidad' check (unidad in ('unidad', 'metro_lineal', 'm2')),
  precio     numeric(14,2),            -- null = precio a confirmar
  notas      text,
  activo     boolean not null default true,
  orden      int not null default 0,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.productos enable row level security;
create policy "productos_leer" on public.productos for select to authenticated using (public.es_usuario());
create policy "productos_crear" on public.productos for insert to authenticated with check (public.es_usuario());
create policy "productos_editar" on public.productos for update to authenticated using (public.es_usuario()) with check (public.es_usuario());
create policy "productos_borrar" on public.productos for delete to authenticated using (public.es_dueno());

create or replace function public.trg_productos_updated()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger productos_updated before update on public.productos
  for each row execute function public.trg_productos_updated();
revoke execute on function public.trg_productos_updated() from public, anon, authenticated;

alter table public.venta_items add column producto_id bigint references public.productos (id) on delete set null;
alter table public.venta_items add column unidad text not null default 'unidad' check (unidad in ('unidad', 'metro_lineal', 'm2'));
create index on public.venta_items (producto_id);

-- Aumento de precios por porcentaje (todos o una categoría). Redondea a la centena.
create or replace function public.fn_productos_aumentar(p_porcentaje numeric, p_categoria text default null)
returns int language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  update public.productos
     set precio = round(precio * (1 + p_porcentaje / 100) / 100) * 100
   where precio is not null and activo and (p_categoria is null or categoria = p_categoria);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.fn_productos_aumentar(numeric, text) from public, anon;
grant execute on function public.fn_productos_aumentar(numeric, text) to authenticated;

-- Número de venta: automático, pero se puede escribir a mano (ventas viejas).
alter table public.ventas alter column numero drop identity;
create sequence public.ventas_numero_seq start with 1001 owned by public.ventas.numero;
alter table public.ventas alter column numero set default nextval('public.ventas_numero_seq');
alter table public.ventas alter column numero set not null;
grant usage on sequence public.ventas_numero_seq to authenticated;

-- Si se carga un número a mano más alto, la numeración automática sigue desde ahí.
create or replace function public.trg_ventas_numero()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_max bigint;
begin
  select max(numero) into v_max from public.ventas;
  if v_max >= (select last_value from public.ventas_numero_seq) then
    perform setval('public.ventas_numero_seq', v_max);
  end if;
  return null;
end $$;
create trigger ventas_numero after insert or update of numero on public.ventas
  for each statement execute function public.trg_ventas_numero();
revoke execute on function public.trg_ventas_numero() from public, anon, authenticated;

-- Catálogo inicial (catálogo de WhatsApp / web, 24/11/2026). Precios a confirmar con Nico.
insert into public.productos (nombre, categoria, unidad, precio, notas, orden) values
  ('Biblioteca París',                  'Hogar',    'unidad',       260000, '1,80 × 0,70 × 0,30 m', 10),
  ('Recibidor Lisboa sin estante',      'Hogar',    'unidad',       165000, '0,90 × 1,00 × 0,30 m', 20),
  ('Recibidor Lisboa con estante',      'Hogar',    'unidad',       175000, '0,90 × 1,00 × 0,30 m', 21),
  ('Mesa de luz Azteca',                'Hogar',    'unidad',       100000, 'Cada una', 30),
  ('Mesa de luz Azteca (par)',          'Hogar',    'unidad',       190000, 'El par', 31),
  ('Mesa de luz Viena',                 'Hogar',    'unidad',       null,   'Precio a confirmar', 32),
  ('Set Atenas',                        'Hogar',    'unidad',       null,   'Precio a confirmar', 40),
  ('Cajonera Lincoln',                  'Hogar',    'unidad',       320000, '1,00 × 0,45 × 0,90 m', 50),
  ('Juego de exterior Terra',           'Hogar',    'unidad',       870000, 'Sillón 2 cuerpos, 2 de 1 cuerpo y mesa', 60),
  ('Tapa / mesada / estante 20 mm',     'Hogar',    'm2',           65000,  'Eucalipto, a medida', 70),
  ('Tapa / mesada / estante 30 mm',     'Hogar',    'm2',           95000,  'Eucalipto, a medida', 71),
  ('Barra desmontable 1,05 m alto',     'Negocios', 'metro_lineal', 290000, null, 100),
  ('Barra desmontable 1,25 m alto',     'Negocios', 'metro_lineal', 310000, null, 101),
  ('Barra Imperial',                    'Negocios', 'metro_lineal', 300000, null, 110),
  ('Barra Valencia',                    'Negocios', 'metro_lineal', 280000, null, 120),
  ('Barra Master',                      'Negocios', 'metro_lineal', 280000, null, 130),
  ('Barra Línea ranurado',              'Negocios', 'metro_lineal', 290000, null, 140),
  ('Barra movible',                     'Negocios', 'unidad',       null,   'Precio a confirmar', 150),
  ('Sillón Director',                   'Negocios', 'unidad',       63000,  null, 160);
