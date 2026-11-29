import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { ok } from "../lib/useDatos";
import { fecha, hoy, MEDIOS, plata } from "../lib/format";
import { categoriaSistema, traerBilleteras } from "../lib/catalogos";
import type { Billetera, Compra, Contacto, Venta } from "../lib/tipos";
import { Boton, Campo, ErrorMsg, InputPlata, Modal } from "./ui";

interface Pendiente {
  id: number;
  etiqueta: string;
  fecha: string;
  total: number;
  pendiente: number;
}

/** Reparte una suma entre las deudas, de la más vieja a la más nueva. */
function repartir(monto: number, pendientes: Pendiente[]): Record<number, number> {
  let resto = monto;
  const r: Record<number, number> = {};
  for (const p of pendientes) {
    const a = Math.min(resto, p.pendiente);
    r[p.id] = Math.max(Math.round(a * 100) / 100, 0);
    resto -= a;
  }
  return r;
}

/**
 * Cobro a un cliente (o pago a un proveedor) mostrando las ventas (o compras) con saldo,
 * para imputar la plata a cada una. Lo que sobra queda a cuenta.
 */
export function CobroImputado({
  abierto,
  contacto,
  tipo,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  contacto: Contacto;
  tipo: "cobro" | "pago";
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const esCobro = tipo === "cobro";
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [billeteras, setBilleteras] = useState<Billetera[]>([]);
  const [f, setF] = useState({ fecha: hoy(), monto: 0, billetera_id: 0, medio: "efectivo", detalle: "" });
  const [aplicado, setAplicado] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    void (async () => {
      const [b, lista] = await Promise.all([
        traerBilleteras(),
        esCobro
          ? supabase
              .from("v_ventas_saldo")
              .select("*")
              .eq("contacto_id", contacto.id)
              .gt("pendiente", 0)
              .not("estado", "in", "(presupuesto,anulada)")
              .order("fecha")
          : supabase.from("v_compras_saldo").select("*").eq("contacto_id", contacto.id).gt("pendiente", 0).neq("estado", "anulada").order("fecha"),
      ]);
      const bs = b.filter((x) => x.activa);
      setBilleteras(bs);
      const ps: Pendiente[] = esCobro
        ? (ok(lista) as Venta[]).map((v) => ({ id: v.id, etiqueta: `Venta #${v.numero}`, fecha: v.fecha, total: Number(v.total), pendiente: Number(v.pendiente) }))
        : (ok(lista) as Compra[]).map((c) => ({
            id: c.id,
            etiqueta: `Compra${c.comprobante ? " " + c.comprobante : ""}`,
            fecha: c.fecha,
            total: Number(c.total),
            pendiente: Number(c.pendiente),
          }));
      setPendientes(ps);
      const deuda = ps.reduce((s, p) => s + p.pendiente, 0);
      setF({ fecha: hoy(), monto: deuda, billetera_id: bs[0]?.id ?? 0, medio: "efectivo", detalle: "" });
      setAplicado(repartir(deuda, ps));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const totalAplicado = Object.values(aplicado).reduce((s, n) => s + (n || 0), 0);
  const aCuenta = Math.round((f.monto - totalAplicado) * 100) / 100;
  const deudaTotal = pendientes.reduce((s, p) => s + p.pendiente, 0);

  function cambiarMonto(n: number) {
    setF({ ...f, monto: n });
    setAplicado(repartir(n, pendientes));
  }

  async function guardar() {
    if (!f.monto || f.monto <= 0) return setError("Poné el monto.");
    if (!f.billetera_id) return setError("Elegí la billetera.");
    if (aCuenta < -0.009) return setError("Lo aplicado a las ventas supera el monto.");
    for (const p of pendientes) if ((aplicado[p.id] ?? 0) > p.pendiente + 0.009) return setError(`En ${p.etiqueta} pusiste más que el saldo.`);
    setGuardando(true);
    setError(null);
    try {
      const cat = await categoriaSistema(esCobro ? "Cobro de venta" : "Pago a proveedor", esCobro ? "ingreso" : "egreso");
      const base = {
        fecha: f.fecha,
        tipo: esCobro ? "ingreso" : "egreso",
        billetera_id: f.billetera_id,
        medio: f.medio,
        categoria_id: cat,
        contacto_id: contacto.id,
      };
      const filas = pendientes
        .filter((p) => (aplicado[p.id] ?? 0) > 0)
        .map((p) => ({
          ...base,
          monto: aplicado[p.id],
          descripcion: `${esCobro ? "Cobro" : "Pago"} ${p.etiqueta.toLowerCase()}${f.detalle ? " · " + f.detalle : ""}`,
          venta_id: esCobro ? p.id : null,
          compra_id: esCobro ? null : p.id,
        }));
      if (aCuenta > 0.009) filas.push({ ...base, monto: aCuenta, descripcion: `${esCobro ? "Cobro" : "Pago"} a cuenta${f.detalle ? " · " + f.detalle : ""}`, venta_id: null, compra_id: null });
      ok(await supabase.from("movimientos").insert(filas));
      onGuardado();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={`${esCobro ? "Cobro a" : "Pago a"} ${contacto.nombre}`}
      abierto={abierto}
      onCerrar={onCerrar}
      ancho="max-w-2xl"
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={() => void guardar()} disabled={guardando}>
            Guardar {esCobro ? "cobro" : "pago"}
          </Boton>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Monto" ayuda={deudaTotal > 0 ? `${esCobro ? "Debe" : "Le debemos"} ${plata(deudaTotal)} en ${esCobro ? "ventas" : "compras"}` : undefined}>
          <InputPlata valor={f.monto} onCambio={cambiarMonto} autoFocus />
        </Campo>
        <Campo etiqueta="Fecha">
          <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
        <Campo etiqueta={esCobro ? "Entra a" : "Sale de"}>
          <select className="campo" value={f.billetera_id} onChange={(e) => setF({ ...f, billetera_id: Number(e.target.value) })}>
            {billeteras.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Medio">
          <select className="campo" value={f.medio} onChange={(e) => setF({ ...f, medio: e.target.value })}>
            {Object.entries(MEDIOS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Detalle (opcional)" className="sm:col-span-2">
          <input className="campo" placeholder="Ej. transferencia Galicia" value={f.detalle} onChange={(e) => setF({ ...f, detalle: e.target.value })} />
        </Campo>
      </div>

      <div className="mt-4 rounded-md border border-linea">
        <div className="border-b border-linea px-3 py-2 text-sm text-apagado">
          {esCobro ? "Ventas con saldo" : "Compras sin pagar"}: a cuál va la plata
        </div>
        {pendientes.length === 0 ? (
          <div className="px-3 py-4 text-sm text-apagado">No tiene {esCobro ? "ventas" : "compras"} con saldo. Todo queda a cuenta.</div>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th></th>
                <th className="der">Saldo</th>
                <th className="der">Aplicar</th>
              </tr>
            </thead>
            <tbody>
              {pendientes.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.etiqueta}
                    <div className="text-xs text-apagado">
                      {fecha(p.fecha)} · total {plata(p.total)}
                    </div>
                  </td>
                  <td className="der">{plata(p.pendiente)}</td>
                  <td className="der w-40">
                    <InputPlata valor={aplicado[p.id] ?? 0} onCambio={(n) => setAplicado({ ...aplicado, [p.id]: n })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="flex justify-between border-t border-linea px-3 py-2 text-sm">
          <span className="text-apagado">Queda a cuenta</span>
          <span className={`num ${aCuenta < -0.009 ? "text-rojo" : ""}`}>{plata(aCuenta)}</span>
        </div>
      </div>

      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
    </Modal>
  );
}
