import { EMPRESA } from "./empresa";
import { ESTADOS_VENTA, fecha, hoy } from "./format";
import type { Contacto, Movimiento, Renglon, Venta } from "./tipos";

/** Montos para WhatsApp: $ 1.234.567 (sin centavos si es redondo). */
function monto(n: number | string): string {
  const v = Number(n ?? 0);
  const conDec = Math.round(v * 100) % 100 !== 0;
  return "$ " + v.toLocaleString("es-AR", { minimumFractionDigits: conDec ? 2 : 0, maximumFractionDigits: 2 });
}

const UNI: Record<string, string> = { metro_lineal: " m", m2: " m²" };
const cant = (n: number) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 });
const SEP = "━━━━━━━━━━━━━━━━━━━━";

function pie(): string[] {
  return ["", `*${EMPRESA.nombre}*`, `📍 ${EMPRESA.direccion}`, `📱 ${EMPRESA.whatsapp} · IG ${EMPRESA.instagram}`];
}

/** Venta o presupuesto, con el formato de WhatsApp (negritas con *), para pegar en un chat. */
export function textoVenta(v: Venta, c: Contacto, items: Renglon[], cobros: Movimiento[]): string {
  const esPres = v.estado === "presupuesto";
  const l: string[] = [SEP, `${esPres ? "📝 *PRESUPUESTO" : "🛒 *VENTA"} N° ${v.numero}*`, `📅 ${fecha(v.fecha)}`, `👤 ${c.nombre}`, "", "*Detalle*"];
  for (const r of items) {
    const u = UNI[r.unidad ?? ""] ?? "";
    const sub = Number(r.cantidad) * Number(r.precio_unitario);
    l.push(`• ${cant(r.cantidad)}${u ? u : "x"} ${r.descripcion}`);
    l.push(u || Number(r.cantidad) !== 1 ? `   ${monto(r.precio_unitario)}${u ? " por" + (u === " m" ? " metro" : " m²") : " c/u"} → ${monto(sub)}` : `   ${monto(sub)}`);
  }
  l.push("");
  if (Number(v.descuento) > 0) l.push(`Descuento: -${monto(v.descuento)}`);
  l.push(`*TOTAL: ${monto(v.total)}*`);
  if (!esPres) {
    const pagado = cobros.reduce((s, m) => s + Number(m.monto), 0);
    if (pagado > 0) l.push(`Pagado: ${monto(pagado)}`);
    l.push(Number(v.pendiente) > 0 ? `💵 *Saldo: ${monto(v.pendiente)}*` : "✅ *PAGADO*");
    if (v.estado !== "confirmada") l.push(`Estado: ${ESTADOS_VENTA[v.estado] ?? v.estado}`);
  }
  if (v.fecha_entrega) l.push(`📦 Entrega: ${fecha(v.fecha_entrega)}`);
  if (v.notas?.trim()) l.push("", `📝 ${v.notas.trim()}`);
  if (esPres) l.push("", `Formas de pago: ${EMPRESA.pagos}.`);
  l.push(...pie(), SEP);
  return l.join("\n");
}

/** Estado de cuenta resumido para WhatsApp: saldo y ventas con saldo. */
export function textoEstadoCuenta(c: Contacto, saldo: number, ventasPendientes: Venta[]): string {
  const l: string[] = [SEP, `📊 *ESTADO DE CUENTA*`, `👤 ${c.nombre}`, `📅 Al ${fecha(hoy())}`, ""];
  if (ventasPendientes.length > 0) {
    l.push("*Ventas con saldo*");
    for (const v of ventasPendientes) l.push(`• Venta N° ${v.numero} (${fecha(v.fecha)}): ${monto(v.pendiente)}`);
    l.push("");
  }
  if (saldo > 0.009) l.push(`💵 *Saldo a pagar: ${monto(saldo)}*`);
  else if (saldo < -0.009) l.push(`*Saldo a su favor: ${monto(-saldo)}*`);
  else l.push("✅ *Sin saldo pendiente*");
  l.push(...pie(), SEP);
  return l.join("\n");
}

/** Copia texto al portapapeles (con plan B para navegadores viejos). */
export async function copiar(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* plan B */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
