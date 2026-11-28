import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { EMPRESA } from "./empresa";
import { fecha, MEDIOS, plata } from "./format";
import type { Contacto, Movimiento, Renglon, Venta } from "./tipos";

const NEGRO: [number, number, number] = [18, 18, 20];
const NARANJA: [number, number, number] = [239, 106, 31];
const PERLA: [number, number, number] = [217, 214, 207];
const GRIS: [number, number, number] = [110, 110, 115];

export const UNIDADES: Record<string, string> = { unidad: "u.", metro_lineal: "m lineal", m2: "m²" };

function cantidadTexto(r: Renglon) {
  const n = Number(r.cantidad).toLocaleString("es-AR", { maximumFractionDigits: 2 });
  const u = r.unidad && r.unidad !== "unidad" ? ` ${UNIDADES[r.unidad]}` : "";
  return n + u;
}

/** Monograma LI (perfiles de hierro) dibujado en vectores. */
function logo(doc: jsPDF, x: number, y: number, size: number) {
  const k = size / 110;
  const p = (a: number, b: number): [number, number] => [x + (a + 5) * k, y + (b + 5) * k];
  doc.setLineWidth(11 * k);
  doc.setLineJoin("miter");
  doc.setLineCap("butt");
  const linea = (pts: [number, number][], color: [number, number, number]) => {
    doc.setDrawColor(...color);
    const [x0, y0] = p(...pts[0]);
    const deltas = pts.slice(1).map((q, i) => [(q[0] - pts[i][0]) * k, (q[1] - pts[i][1]) * k]);
    doc.lines(deltas, x0, y0, [1, 1], "S", false);
  };
  linea(
    [
      [43.5, 92.3],
      [10.2, 73],
      [10.2, 27],
      [50, 4],
      [89.8, 27],
      [89.8, 57],
    ],
    PERLA,
  );
  linea(
    [
      [21, 36.5],
      [50, 36.5],
      [50, 96],
      [89.8, 73],
      [89.8, 66],
    ],
    NARANJA,
  );
}

function encabezado(doc: jsPDF, titulo: string, numero: string, fechaTxt: string) {
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NEGRO);
  doc.rect(0, 0, W, 34, "F");
  logo(doc, 12, 6, 22);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(EMPRESA.nombre.toUpperCase(), 38, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...PERLA);
  doc.text(EMPRESA.direccion, 38, 21);
  doc.text(`WhatsApp ${EMPRESA.whatsapp}  ·  Instagram ${EMPRESA.instagram}`, 38, 26);

  doc.setTextColor(...NARANJA);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(titulo.toUpperCase(), W - 12, 15, { align: "right" });
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  if (numero) doc.text(numero, W - 12, 21, { align: "right" });
  doc.text(fechaTxt, W - 12, 26, { align: "right" });
}

function bloqueCliente(doc: jsPDF, c: Contacto, y: number, etiqueta = "Cliente") {
  doc.setTextColor(...GRIS);
  doc.setFontSize(8);
  doc.text(etiqueta.toUpperCase(), 12, y);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(c.nombre, 12, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const extra = [c.telefono, [c.direccion, c.localidad].filter(Boolean).join(", "), c.cuit ? `CUIT/DNI ${c.cuit}` : null].filter(Boolean) as string[];
  extra.forEach((t, i) => doc.text(t, 12, y + 11 + i * 4.5));
  return y + 11 + extra.length * 4.5 + 4;
}

function pie(doc: jsPDF, texto: string) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...NARANJA);
  doc.setLineWidth(0.6);
  doc.line(12, H - 18, W - 12, H - 18);
  doc.setFontSize(7.5);
  doc.setTextColor(...GRIS);
  doc.text(texto, 12, H - 13, { maxWidth: W - 24 });
  doc.text(`${EMPRESA.horario}  ·  ${EMPRESA.pagos}`, 12, H - 8);
}

function filaTotal(doc: jsPDF, y: number, etiqueta: string, valor: string, fuerte = false, xEtiqueta?: number) {
  const W = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", fuerte ? "bold" : "normal");
  doc.setFontSize(fuerte ? 12 : 9.5);
  doc.setTextColor(...(fuerte ? NEGRO : GRIS));
  doc.text(etiqueta, xEtiqueta ?? W - 62, y);
  doc.setTextColor(...(fuerte ? NEGRO : [40, 40, 40] as [number, number, number]));
  doc.text(valor, W - 12, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  return y + (fuerte ? 7 : 5.5);
}

const ultimaY = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

/** PDF de presupuesto o de venta. */
export function pdfVenta(venta: Venta, contacto: Contacto, items: Renglon[], cobros: Movimiento[]): { doc: jsPDF; nombre: string } {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const esPresupuesto = venta.estado === "presupuesto";
  const titulo = esPresupuesto ? "Presupuesto" : "Venta";
  encabezado(doc, titulo, `N° ${venta.numero}`, fecha(venta.fecha));
  let y = bloqueCliente(doc, contacto, 44);

  autoTable(doc, {
    startY: y,
    head: [["Descripción", "Cantidad", "Precio", "Subtotal"]],
    body: items.map((r) => [r.descripcion, cantidadTexto(r), plata(r.precio_unitario), plata(r.subtotal ?? Number(r.cantidad) * Number(r.precio_unitario))]),
    theme: "plain",
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: 2.5, textColor: [30, 30, 30] },
    headStyles: { fillColor: NEGRO, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 244, 241] },
    columnStyles: { 1: { halign: "right", cellWidth: 28 }, 2: { halign: "right", cellWidth: 32 }, 3: { halign: "right", cellWidth: 34 } },
    margin: { left: 12, right: 12 },
  });
  y = ultimaY(doc) + 8;

  const subtotal = items.reduce((s, r) => s + Number(r.subtotal ?? Number(r.cantidad) * Number(r.precio_unitario)), 0);
  if (Number(venta.descuento) > 0) {
    y = filaTotal(doc, y, "Subtotal", plata(subtotal));
    y = filaTotal(doc, y, "Descuento", `- ${plata(venta.descuento)}`);
  }
  y = filaTotal(doc, y + 1, "TOTAL", plata(venta.total), true);

  if (!esPresupuesto && cobros.length > 0) {
    y += 2;
    cobros.forEach((m) => {
      y = filaTotal(doc, y, `${m.descripcion ?? "Pago"} ${fecha(m.fecha)}${m.medio ? " · " + (MEDIOS[m.medio] ?? "") : ""}`.slice(0, 60), `- ${plata(m.monto)}`, false, doc.internal.pageSize.getWidth() - 125);
    });
    y = filaTotal(doc, y + 1, "SALDO", plata(venta.pendiente), true);
  }

  if (venta.fecha_entrega) {
    y += 4;
    doc.setFontSize(9.5);
    doc.setTextColor(30, 30, 30);
    doc.text(`Entrega estimada: ${fecha(venta.fecha_entrega)}`, 12, y);
    y += 6;
  }
  if (venta.notas) {
    y += 2;
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text("NOTAS", 12, y);
    doc.setFontSize(9.5);
    doc.setTextColor(30, 30, 30);
    const lineas = doc.splitTextToSize(venta.notas, doc.internal.pageSize.getWidth() - 24);
    doc.text(lineas, 12, y + 5);
  }

  pie(
    doc,
    esPresupuesto
      ? "Presupuesto válido por 7 días. Los precios pueden cambiar sin previo aviso. Documento no válido como factura."
      : "Comprobante de venta. Documento no válido como factura.",
  );
  const nombre = `${titulo} ${venta.numero} - ${contacto.nombre}.pdf`;
  return { doc, nombre };
}

/** PDF del estado de cuenta: ventas con saldo y movimientos. */
export function pdfEstadoCuenta(
  contacto: Contacto,
  saldo: number,
  ventasPendientes: Venta[],
  movimientos: { fecha: string; concepto: string; importe: number; saldo: number }[],
): { doc: jsPDF; nombre: string } {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const hoyTxt = fecha(new Date().toISOString().slice(0, 10));
  encabezado(doc, "Estado de cuenta", "", hoyTxt);
  let y = bloqueCliente(doc, contacto, 44, contacto.es_cliente ? "Cliente" : "Proveedor");

  doc.setFillColor(245, 244, 241);
  doc.rect(12, y, doc.internal.pageSize.getWidth() - 24, 14, "F");
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  doc.text(saldo > 0 ? "SALDO A PAGAR" : saldo < 0 ? "SALDO A SU FAVOR" : "SALDO", 16, y + 9);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...NEGRO);
  doc.text(plata(Math.abs(saldo)), doc.internal.pageSize.getWidth() - 16, y + 9.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  y += 22;

  const estiloTabla = {
    theme: "plain" as const,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2.2, textColor: [30, 30, 30] as [number, number, number] },
    headStyles: { fillColor: NEGRO, textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [245, 244, 241] as [number, number, number] },
    margin: { left: 12, right: 12 },
  };

  if (ventasPendientes.length > 0) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Ventas con saldo", 12, y);
    doc.setFont("helvetica", "normal");
    autoTable(doc, {
      ...estiloTabla,
      startY: y + 3,
      head: [["Venta", "Fecha", "Total", "Pagado", "Saldo"]],
      body: ventasPendientes.map((v) => [`N° ${v.numero}`, fecha(v.fecha), plata(v.total), plata(v.cobrado), plata(v.pendiente)]),
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right", fontStyle: "bold" } },
    });
    y = ultimaY(doc) + 10;
  }

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Movimientos", 12, y);
  doc.setFont("helvetica", "normal");
  autoTable(doc, {
    ...estiloTabla,
    startY: y + 3,
    head: [["Fecha", "Concepto", "Debe", "Haber", "Saldo"]],
    body: movimientos.map((m) => [
      fecha(m.fecha),
      m.concepto,
      m.importe > 0 ? plata(m.importe) : "",
      m.importe < 0 ? plata(-m.importe) : "",
      plata(m.saldo),
    ]),
    columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
  });

  pie(doc, "Estado de cuenta informativo. Ante cualquier diferencia, consultanos por WhatsApp.");
  return { doc, nombre: `Estado de cuenta - ${contacto.nombre}.pdf` };
}

/** Comparte el PDF (WhatsApp, mail…) desde el celular; en la compu lo descarga. */
export async function compartirPdf(doc: jsPDF, nombre: string, texto: string) {
  const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [archivo] }) && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
    try {
      await nav.share({ files: [archivo], title: nombre, text: texto });
      return "compartido";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelado";
    }
  }
  doc.save(nombre);
  return "descargado";
}
