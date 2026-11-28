-- Línea Industrial · Gestión
-- Esquema inicial: usuarios, contactos (clientes y proveedores), caja, ventas,
-- compras, cuentas corrientes y sueldos.
--
-- Convenciones
--   * Montos en pesos, numeric(14,2).
--   * Cuenta corriente: saldo > 0 = el contacto nos debe; saldo < 0 = le debemos.
--   * Todo usuario cargado en `usuarios` (activo) puede leer y grabar.
--     Borrar registros queda solo para el rol 'dueno'.

-- ───────────────────────── Usuarios ─────────────────────────
create table public.usuarios (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null,
  rol        text not null default 'operador' check (rol in ('dueno', 'operador')),
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.es_usuario()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios where user_id = auth.uid() and activo);
$$;

create or replace function public.es_dueno()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios where user_id = auth.uid() and activo and rol = 'dueno');
$$;

-- ───────────────────────── Contactos ─────────────────────────
-- Un contacto puede ser cliente, proveedor o las dos cosas (ej. Plegarte).
create table public.contactos (
  id           bigint generated always as identity primary key,
  nombre       text not null,
  es_cliente   boolean not null default true,
  es_proveedor boolean not null default false,
  telefono     text,
  email        text,
  direccion    text,
  localidad    text,
  cuit         text,
  rubro        text,
  notas        text,
  activo       boolean not null default true,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  constraint contacto_con_rol check (es_cliente or es_proveedor)
);
create index on public.contactos (lower(nombre));

-- ───────────────────────── Caja ─────────────────────────
create table public.billeteras (
  id     bigint generated always as identity primary key,
  nombre text not null unique,
  tipo   text not null default 'efectivo' check (tipo in ('efectivo', 'banco', 'billetera_virtual', 'otro')),
  activa boolean not null default true,
  orden  int not null default 0
);

create table public.categorias (
  id      bigint generated always as identity primary key,
  nombre  text not null,
  tipo    text not null check (tipo in ('ingreso', 'egreso')),
  sistema boolean not null default false, -- las usa la app (ventas, compras, sueldos): no se borran
  activa  boolean not null default true,
  unique (nombre, tipo)
);

-- ───────────────────────── Ventas ─────────────────────────
create table public.ventas (
  id            bigint generated always as identity primary key,
  numero        bigint generated always as identity (start with 1001) unique,
  fecha         date not null default current_date,
  contacto_id   bigint not null references public.contactos (id),
  estado        text not null default 'confirmada'
                check (estado in ('presupuesto', 'confirmada', 'en_fabricacion', 'lista', 'entregada', 'anulada')),
  fecha_entrega date,
  descuento     numeric(14,2) not null default 0,
  total         numeric(14,2) not null default 0, -- suma de renglones − descuento (lo mantiene un disparador)
  notas         text,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid()
);
create index on public.ventas (contacto_id);
create index on public.ventas (fecha desc);

create table public.venta_items (
  id              bigint generated always as identity primary key,
  venta_id        bigint not null references public.ventas (id) on delete cascade,
  descripcion     text not null,
  cantidad        numeric(12,2) not null default 1 check (cantidad > 0),
  precio_unitario numeric(14,2) not null default 0,
  subtotal        numeric(14,2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  orden           int not null default 0
);
create index on public.venta_items (venta_id);

-- ───────────────────────── Compras ─────────────────────────
create table public.compras (
  id          bigint generated always as identity primary key,
  fecha       date not null default current_date,
  contacto_id bigint not null references public.contactos (id),
  comprobante text, -- número de factura o remito
  estado      text not null default 'confirmada' check (estado in ('confirmada', 'anulada')),
  total       numeric(14,2) not null default 0, -- suma de renglones (disparador)
  notas       text,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index on public.compras (contacto_id);
create index on public.compras (fecha desc);

create table public.compra_items (
  id              bigint generated always as identity primary key,
  compra_id       bigint not null references public.compras (id) on delete cascade,
  descripcion     text not null,
  cantidad        numeric(12,2) not null default 1 check (cantidad > 0),
  precio_unitario numeric(14,2) not null default 0,
  subtotal        numeric(14,2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  orden           int not null default 0
);
create index on public.compra_items (compra_id);

-- ───────────────────────── Sueldos ─────────────────────────
create table public.empleados (
  id          bigint generated always as identity primary key,
  nombre      text not null,
  puesto      text,
  telefono    text,
  cuil        text,
  modalidad   text not null default 'quincenal' check (modalidad in ('mensual', 'quincenal', 'semanal', 'por_dia')),
  monto_base  numeric(14,2) not null default 0, -- sueldo del período, o valor del día si es por_dia
  fecha_ingreso date,
  activo      boolean not null default true,
  notas       text,
  created_at  timestamptz not null default now()
);

create table public.liquidaciones (
  id            bigint generated always as identity primary key,
  empleado_id   bigint not null references public.empleados (id),
  desde         date not null,
  hasta         date not null,
  dias          numeric(6,2),            -- solo para por_dia
  basico        numeric(14,2) not null default 0,
  extras        numeric(14,2) not null default 0, -- horas extra, premios
  descuentos    numeric(14,2) not null default 0, -- faltas, otros
  adelantos     numeric(14,2) not null default 0, -- adelantos descontados en esta liquidación
  neto          numeric(14,2) generated always as (basico + extras - descuentos - adelantos) stored,
  notas         text,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  check (hasta >= desde)
);
create index on public.liquidaciones (empleado_id, hasta desc);

-- ───────────────────────── Movimientos de caja ─────────────────────────
-- Cada ingreso o egreso de plata. Si tiene contacto, impacta su cuenta corriente.
-- Una transferencia entre billeteras son dos filas con el mismo transferencia_id.
create table public.movimientos (
  id              bigint generated always as identity primary key,
  fecha           date not null default current_date,
  tipo            text not null check (tipo in ('ingreso', 'egreso')),
  billetera_id    bigint not null references public.billeteras (id),
  monto           numeric(14,2) not null check (monto > 0),
  categoria_id    bigint references public.categorias (id),
  medio           text check (medio in ('efectivo', 'transferencia', 'tarjeta_debito', 'tarjeta_credito', 'mercado_pago', 'cheque', 'otro')),
  descripcion     text,
  contacto_id     bigint references public.contactos (id),
  venta_id        bigint references public.ventas (id) on delete set null,
  compra_id       bigint references public.compras (id) on delete set null,
  empleado_id     bigint references public.empleados (id),
  liquidacion_id  bigint references public.liquidaciones (id) on delete set null,
  es_adelanto     boolean not null default false, -- adelanto de sueldo (se descuenta en la próxima liquidación)
  transferencia_id uuid,                           -- pase entre billeteras
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  check (not es_adelanto or (empleado_id is not null and tipo = 'egreso')),
  check (transferencia_id is null or (contacto_id is null and venta_id is null and compra_id is null and empleado_id is null))
);
create index on public.movimientos (fecha desc);
create index on public.movimientos (billetera_id);
create index on public.movimientos (contacto_id);
create index on public.movimientos (venta_id);
create index on public.movimientos (compra_id);
create index on public.movimientos (empleado_id);

-- Saldos iniciales o ajustes de cuenta corriente que no pasan por la caja.
-- monto > 0 = el contacto nos debe más; < 0 = le debemos más.
create table public.cc_ajustes (
  id          bigint generated always as identity primary key,
  fecha       date not null default current_date,
  contacto_id bigint not null references public.contactos (id),
  monto       numeric(14,2) not null check (monto <> 0),
  descripcion text not null,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index on public.cc_ajustes (contacto_id);

-- ───────────────────────── Disparadores de totales ─────────────────────────
create or replace function public.fn_recalcular_venta(p_venta bigint)
returns void language sql security definer set search_path = public as $$
  update public.ventas v
     set total = greatest(coalesce((select sum(subtotal) from public.venta_items where venta_id = p_venta), 0) - v.descuento, 0)
   where v.id = p_venta;
$$;

create or replace function public.trg_venta_items_total()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.fn_recalcular_venta(coalesce(new.venta_id, old.venta_id));
  if tg_op = 'UPDATE' and new.venta_id <> old.venta_id then
    perform public.fn_recalcular_venta(old.venta_id);
  end if;
  return null;
end $$;

create trigger venta_items_total after insert or update or delete on public.venta_items
  for each row execute function public.trg_venta_items_total();

create or replace function public.trg_venta_descuento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.descuento is distinct from old.descuento then
    perform public.fn_recalcular_venta(new.id);
  end if;
  return null;
end $$;

create trigger venta_descuento after update of descuento on public.ventas
  for each row execute function public.trg_venta_descuento();

create or replace function public.fn_recalcular_compra(p_compra bigint)
returns void language sql security definer set search_path = public as $$
  update public.compras c
     set total = coalesce((select sum(subtotal) from public.compra_items where compra_id = p_compra), 0)
   where c.id = p_compra;
$$;

create or replace function public.trg_compra_items_total()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.fn_recalcular_compra(coalesce(new.compra_id, old.compra_id));
  if tg_op = 'UPDATE' and new.compra_id <> old.compra_id then
    perform public.fn_recalcular_compra(old.compra_id);
  end if;
  return null;
end $$;

create trigger compra_items_total after insert or update or delete on public.compra_items
  for each row execute function public.trg_compra_items_total();

-- El cobro de una venta o el pago de una compra hereda el contacto.
create or replace function public.trg_movimiento_contacto()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.venta_id is not null and new.contacto_id is null then
    select contacto_id into new.contacto_id from public.ventas where id = new.venta_id;
  end if;
  if new.compra_id is not null and new.contacto_id is null then
    select contacto_id into new.contacto_id from public.compras where id = new.compra_id;
  end if;
  return new;
end $$;

create trigger movimiento_contacto before insert or update on public.movimientos
  for each row execute function public.trg_movimiento_contacto();

-- ───────────────────────── Vistas ─────────────────────────
-- Cuenta corriente: una fila por hecho que mueve el saldo de un contacto.
-- importe > 0 suma a lo que nos deben; < 0 resta (o suma a lo que debemos).
create or replace view public.v_cc_movimientos with (security_invoker = true) as
  select 'venta'::text as origen, v.id as origen_id, v.contacto_id, v.fecha,
         'Venta #' || v.numero as concepto, v.total as importe
    from public.ventas v
   where v.estado not in ('presupuesto', 'anulada')
  union all
  select 'compra', c.id, c.contacto_id, c.fecha,
         'Compra' || coalesce(' ' || c.comprobante, ''), -c.total
    from public.compras c
   where c.estado <> 'anulada'
  union all
  select 'cobro', m.id, m.contacto_id, m.fecha,
         coalesce(nullif(m.descripcion, ''), 'Cobro'), -m.monto
    from public.movimientos m
   where m.contacto_id is not null and m.tipo = 'ingreso'
  union all
  select 'pago', m.id, m.contacto_id, m.fecha,
         coalesce(nullif(m.descripcion, ''), 'Pago'), m.monto
    from public.movimientos m
   where m.contacto_id is not null and m.tipo = 'egreso'
  union all
  select 'ajuste', a.id, a.contacto_id, a.fecha, a.descripcion, a.monto
    from public.cc_ajustes a;

create or replace view public.v_cc_saldos with (security_invoker = true) as
  select c.id as contacto_id, c.nombre, c.es_cliente, c.es_proveedor, c.telefono,
         coalesce(sum(m.importe), 0)::numeric(14,2) as saldo,
         max(m.fecha) as ultimo_movimiento
    from public.contactos c
    left join public.v_cc_movimientos m on m.contacto_id = c.id
   group by c.id;

create or replace view public.v_billeteras_saldo with (security_invoker = true) as
  select b.id, b.nombre, b.tipo, b.activa, b.orden,
         coalesce(sum(case when m.tipo = 'ingreso' then m.monto else -m.monto end), 0)::numeric(14,2) as saldo
    from public.billeteras b
    left join public.movimientos m on m.billetera_id = b.id
   group by b.id;

-- Cobrado por venta (para mostrar saldo pendiente de cada venta).
create or replace view public.v_ventas_saldo with (security_invoker = true) as
  select v.*, c.nombre as contacto_nombre,
         coalesce((select sum(monto) from public.movimientos m where m.venta_id = v.id and m.tipo = 'ingreso'), 0)::numeric(14,2) as cobrado,
         (v.total - coalesce((select sum(monto) from public.movimientos m where m.venta_id = v.id and m.tipo = 'ingreso'), 0))::numeric(14,2) as pendiente
    from public.ventas v
    join public.contactos c on c.id = v.contacto_id;

create or replace view public.v_compras_saldo with (security_invoker = true) as
  select co.*, c.nombre as contacto_nombre,
         coalesce((select sum(monto) from public.movimientos m where m.compra_id = co.id and m.tipo = 'egreso'), 0)::numeric(14,2) as pagado,
         (co.total - coalesce((select sum(monto) from public.movimientos m where m.compra_id = co.id and m.tipo = 'egreso'), 0))::numeric(14,2) as pendiente
    from public.compras co
    join public.contactos c on c.id = co.contacto_id;

-- Adelantos de cada empleado todavía no descontados en una liquidación.
create or replace view public.v_empleados_resumen with (security_invoker = true) as
  select e.*,
         coalesce((select sum(m.monto) from public.movimientos m
                    where m.empleado_id = e.id and m.es_adelanto), 0)
       - coalesce((select sum(l.adelantos) from public.liquidaciones l where l.empleado_id = e.id), 0)
         as adelantos_pendientes,
         coalesce((select sum(l.neto) from public.liquidaciones l where l.empleado_id = e.id), 0)
       - coalesce((select sum(m.monto) from public.movimientos m
                    where m.empleado_id = e.id and not m.es_adelanto), 0)
         as sueldo_a_pagar,
         (select max(l.hasta) from public.liquidaciones l where l.empleado_id = e.id) as ultima_liquidacion
    from public.empleados e;

create or replace view public.v_liquidaciones_saldo with (security_invoker = true) as
  select l.*, e.nombre as empleado_nombre,
         coalesce((select sum(m.monto) from public.movimientos m where m.liquidacion_id = l.id), 0)::numeric(14,2) as pagado,
         (l.neto - coalesce((select sum(m.monto) from public.movimientos m where m.liquidacion_id = l.id), 0))::numeric(14,2) as pendiente
    from public.liquidaciones l
    join public.empleados e on e.id = l.empleado_id;

-- ───────────────────────── Transferencia entre billeteras ─────────────────────────
create or replace function public.fn_transferir(p_fecha date, p_desde bigint, p_hacia bigint, p_monto numeric, p_descripcion text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid := gen_random_uuid();
begin
  if p_desde = p_hacia then raise exception 'Elegí dos billeteras distintas'; end if;
  insert into public.movimientos (fecha, tipo, billetera_id, monto, descripcion, transferencia_id)
  values (p_fecha, 'egreso', p_desde, p_monto, coalesce(p_descripcion, 'Pase entre billeteras'), v_id),
         (p_fecha, 'ingreso', p_hacia, p_monto, coalesce(p_descripcion, 'Pase entre billeteras'), v_id);
  return v_id;
end $$;

-- ───────────────────────── Seguridad (RLS) ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['contactos','billeteras','categorias','ventas','venta_items','compras',
                           'compra_items','empleados','liquidaciones','movimientos','cc_ajustes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s_leer" on public.%1$I for select to authenticated using (public.es_usuario())', t);
    execute format('create policy "%1$s_crear" on public.%1$I for insert to authenticated with check (public.es_usuario())', t);
    execute format('create policy "%1$s_editar" on public.%1$I for update to authenticated using (public.es_usuario()) with check (public.es_usuario())', t);
    execute format('create policy "%1$s_borrar" on public.%1$I for delete to authenticated using (public.es_dueno())', t);
  end loop;
end $$;

-- Renglones de venta/compra: cualquiera que pueda editar la venta puede borrar sus renglones.
drop policy "venta_items_borrar" on public.venta_items;
create policy "venta_items_borrar" on public.venta_items for delete to authenticated using (public.es_usuario());
drop policy "compra_items_borrar" on public.compra_items;
create policy "compra_items_borrar" on public.compra_items for delete to authenticated using (public.es_usuario());

alter table public.usuarios enable row level security;
create policy "usuarios_leer" on public.usuarios for select to authenticated using (user_id = auth.uid() or public.es_usuario());
create policy "usuarios_admin" on public.usuarios for all to authenticated using (public.es_dueno()) with check (public.es_dueno());

revoke execute on function public.fn_recalcular_venta(bigint) from public, anon, authenticated;
revoke execute on function public.fn_recalcular_compra(bigint) from public, anon, authenticated;

-- ───────────────────────── Datos iniciales ─────────────────────────
insert into public.billeteras (nombre, tipo, orden) values
  ('Efectivo', 'efectivo', 1),
  ('Banco', 'banco', 2),
  ('Mercado Pago', 'billetera_virtual', 3);

insert into public.categorias (nombre, tipo, sistema) values
  ('Cobro de venta', 'ingreso', true),
  ('Otros ingresos', 'ingreso', false),
  ('Pago a proveedor', 'egreso', true),
  ('Sueldos', 'egreso', true),
  ('Adelantos de sueldo', 'egreso', true),
  ('Alquiler', 'egreso', false),
  ('Servicios (luz, gas, internet)', 'egreso', false),
  ('Fletes y combustible', 'egreso', false),
  ('Herramientas y mantenimiento', 'egreso', false),
  ('Publicidad', 'egreso', false),
  ('Impuestos', 'egreso', false),
  ('Comisiones bancarias', 'egreso', false),
  ('Retiro de socios', 'egreso', false),
  ('Otros gastos', 'egreso', false);

insert into public.contactos (nombre, es_cliente, es_proveedor, direccion, localidad, notas)
values ('Plegarte', true, true, null, 'San Fernando', 'Cliente y proveedor: comparten galpón.');
