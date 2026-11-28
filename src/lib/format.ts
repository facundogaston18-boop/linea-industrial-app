const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function plata(n: number | string | null | undefined): string {
  const v = Number(n ?? 0);
  return pesos.format(Math.round(v));
}

export function fecha(d: string | null | undefined): string {
  if (!d) return "";
  const [y, m, dia] = d.slice(0, 10).split("-");
  return `${dia}/${m}/${y.slice(2)}`;
}

export function hoy(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function primerDiaMes(base = hoy()): string {
  return base.slice(0, 8) + "01";
}

/** Convierte "150.000,50" o "150000.5" en número. */
export function aNumero(txt: string): number {
  const limpio = txt.replace(/\s|\$/g, "");
  if (limpio.includes(",")) return Number(limpio.replace(/\./g, "").replace(",", ".")) || 0;
  // "150.000" sin coma: los puntos son de miles
  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) return Number(limpio.replace(/\./g, "")) || 0;
  return Number(limpio) || 0;
}

export const ESTADOS_VENTA: Record<string, string> = {
  presupuesto: "Presupuesto",
  confirmada: "Confirmada",
  en_fabricacion: "En fabricación",
  lista: "Lista para entregar",
  entregada: "Entregada",
  anulada: "Anulada",
};

export const MEDIOS: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta_debito: "Tarjeta de débito",
  tarjeta_credito: "Tarjeta de crédito / cuotas",
  mercado_pago: "Mercado Pago",
  cheque: "Cheque",
  otro: "Otro",
};

export const MODALIDADES: Record<string, string> = {
  mensual: "Mensual",
  quincenal: "Quincenal",
  semanal: "Semanal",
  por_dia: "Por día",
};
