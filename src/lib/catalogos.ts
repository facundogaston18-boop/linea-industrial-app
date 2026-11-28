import { supabase } from "./supabase";
import { ok } from "./useDatos";
import type { Billetera, Categoria, Contacto, Empleado } from "./tipos";

export async function traerContactos(filtro?: "cliente" | "proveedor"): Promise<Contacto[]> {
  let q = supabase.from("contactos").select("*").order("nombre");
  if (filtro === "cliente") q = q.eq("es_cliente", true);
  if (filtro === "proveedor") q = q.eq("es_proveedor", true);
  return ok(await q);
}

export async function traerBilleteras(): Promise<Billetera[]> {
  return ok(await supabase.from("v_billeteras_saldo").select("*").order("orden"));
}

export async function traerCategorias(): Promise<Categoria[]> {
  return ok(await supabase.from("categorias").select("*").order("tipo").order("nombre"));
}

export async function traerEmpleados(): Promise<Empleado[]> {
  return ok(await supabase.from("v_empleados_resumen").select("*").order("nombre"));
}

export async function categoriaSistema(nombre: string, tipo: "ingreso" | "egreso"): Promise<number | null> {
  const r = ok(
    await supabase.from("categorias").select("id").eq("nombre", nombre).eq("tipo", tipo).maybeSingle(),
  ) as { id: number } | null;
  return r?.id ?? null;
}
