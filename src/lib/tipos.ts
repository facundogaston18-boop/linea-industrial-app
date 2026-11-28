export interface Usuario {
  user_id: string;
  nombre: string;
  rol: "dueno" | "operador";
  activo: boolean;
}

export interface Contacto {
  id: number;
  nombre: string;
  es_cliente: boolean;
  es_proveedor: boolean;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  localidad: string | null;
  cuit: string | null;
  rubro: string | null;
  notas: string | null;
  activo: boolean;
  lista_precios?: "general" | "especial";
}

export interface Billetera {
  id: number;
  nombre: string;
  tipo: string;
  activa: boolean;
  orden: number;
  saldo?: number;
}

export interface Categoria {
  id: number;
  nombre: string;
  tipo: "ingreso" | "egreso";
  sistema: boolean;
  activa: boolean;
}

export interface Renglon {
  id?: number;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  subtotal?: number;
  orden?: number;
  producto_id?: number | null;
  unidad?: string;
}

export interface Producto {
  id: number;
  nombre: string;
  categoria: string;
  unidad: "unidad" | "metro_lineal" | "m2";
  precio: number | null;
  precio_especial?: number | null;
  notas: string | null;
  activo: boolean;
  orden: number;
}

export type ListaPrecios = "general" | "especial";

/** Precio del producto según la lista del cliente (la especial cae a la general si no tiene). */
export function precioDe(p: Producto, lista: ListaPrecios = "general"): number | null {
  if (lista === "especial" && p.precio_especial != null) return Number(p.precio_especial);
  return p.precio == null ? null : Number(p.precio);
}

export interface Venta {
  id: number;
  numero: number;
  fecha: string;
  contacto_id: number;
  contacto_nombre: string;
  estado: string;
  fecha_entrega: string | null;
  descuento: number;
  total: number;
  notas: string | null;
  cobrado: number;
  pendiente: number;
}

export interface Compra {
  id: number;
  fecha: string;
  contacto_id: number;
  contacto_nombre: string;
  comprobante: string | null;
  estado: string;
  total: number;
  notas: string | null;
  pagado: number;
  pendiente: number;
}

export interface Movimiento {
  id: number;
  fecha: string;
  tipo: "ingreso" | "egreso";
  billetera_id: number;
  monto: number;
  categoria_id: number | null;
  medio: string | null;
  descripcion: string | null;
  contacto_id: number | null;
  venta_id: number | null;
  compra_id: number | null;
  empleado_id: number | null;
  liquidacion_id: number | null;
  es_adelanto: boolean;
  transferencia_id: string | null;
  billeteras?: { nombre: string } | null;
  categorias?: { nombre: string } | null;
  contactos?: { nombre: string } | null;
  empleados?: { nombre: string } | null;
}

export interface Empleado {
  id: number;
  nombre: string;
  puesto: string | null;
  telefono: string | null;
  cuil: string | null;
  modalidad: string;
  monto_base: number;
  fecha_ingreso: string | null;
  activo: boolean;
  notas: string | null;
  adelantos_pendientes?: number;
  sueldo_a_pagar?: number;
  ultima_liquidacion?: string | null;
}

export interface Liquidacion {
  id: number;
  empleado_id: number;
  empleado_nombre: string;
  desde: string;
  hasta: string;
  dias: number | null;
  basico: number;
  extras: number;
  descuentos: number;
  adelantos: number;
  neto: number;
  notas: string | null;
  pagado: number;
  pendiente: number;
}

export interface SaldoCC {
  contacto_id: number;
  nombre: string;
  es_cliente: boolean;
  es_proveedor: boolean;
  telefono: string | null;
  saldo: number;
  ultimo_movimiento: string | null;
}

export interface MovimientoCC {
  origen: "venta" | "compra" | "cobro" | "pago" | "ajuste";
  origen_id: number;
  contacto_id: number;
  fecha: string;
  concepto: string;
  importe: number;
}
