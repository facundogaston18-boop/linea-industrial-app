import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { fecha, MEDIOS } from "../lib/format";
import type { Compra, Movimiento, Renglon } from "../lib/tipos";
import { borrarMovimiento, FormMovimiento } from "../components/Formularios";
import { Boton, Cargando, Encabezado, ErrorMsg, Insignia, Plata, Tarjeta, Vacio } from "../components/ui";
import { FormCompra } from "./Compras";

export function CompraDetalle() {
  const { id } = useParams();
  const nav = useNavigate();
  const { esDueno } = useAuth();
  const [editar, setEditar] = useState(false);
  const [pagar, setPagar] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, cargando, recargar } = useDatos(async () => {
    const [c, items, movs] = await Promise.all([
      supabase.from("v_compras_saldo").select("*").eq("id", id).single(),
      supabase.from("compra_items").select("*").eq("compra_id", id).order("orden"),
      supabase.from("movimientos").select("*, billeteras(nombre)").eq("compra_id", id).order("fecha"),
    ]);
    return { compra: ok(c) as Compra, items: ok(items) as Renglon[], movs: ok(movs) as Movimiento[] };
  }, [id]);

  async function borrar() {
    if (!data) return;
    if (data.movs.length > 0) return setErr("Tiene pagos cargados. Borrá primero los pagos o anulá la compra.");
    if (!confirm("¿Borrar esta compra? No se puede deshacer.")) return;
    try {
      ok(await supabase.from("compras").delete().eq("id", id));
      nav("/compras");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function quitarPago(m: Movimiento) {
    if (!confirm("¿Borrar este pago?")) return;
    try {
      await borrarMovimiento(m.id, null);
      void recargar();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  if (cargando && !data) return <Cargando />;
  if (error || !data) return <ErrorMsg msg={error ?? "No se encontró la compra."} />;
  const { compra, items, movs } = data;

  return (
    <>
      <Link to="/compras" className="mb-3 inline-block text-sm text-apagado hover:text-naranja">
        ← Compras
      </Link>
      <Encabezado
        titulo={`Compra${compra.comprobante ? " " + compra.comprobante : ""}`}
        sub={`${fecha(compra.fecha)} · ${compra.contacto_nombre}`}
        acciones={
          <>
            {compra.pendiente > 0 && compra.estado !== "anulada" && <Boton onClick={() => setPagar(true)}>Registrar pago</Boton>}
            <Boton variante="secundario" onClick={() => setEditar(true)}>
              Editar
            </Boton>
          </>
        }
      />
      {compra.estado === "anulada" && (
        <div className="mb-3">
          <Insignia tono="rojo">Anulada: no cuenta en la cuenta corriente</Insignia>
        </div>
      )}
      <ErrorMsg msg={err} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Descripción</th>
                  <th className="der">Cant.</th>
                  <th className="der">Precio</th>
                  <th className="der">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td>{r.descripcion}</td>
                    <td className="der num">{Number(r.cantidad)}</td>
                    <td className="der">
                      <Plata n={r.precio_unitario} />
                    </td>
                    <td className="der">
                      <Plata n={r.subtotal} />
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={3} className="der titulo">
                    Total
                  </td>
                  <td className="der text-lg font-semibold">
                    <Plata n={compra.total} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {compra.notas && <p className="whitespace-pre-wrap border-t border-linea px-4 py-3 text-sm text-perla">{compra.notas}</p>}
        </Tarjeta>
        <div className="flex flex-col gap-4">
          <Tarjeta>
            <div className="border-b border-linea px-4 py-3">
              <h2 className="titulo text-base">Pagos</h2>
            </div>
            {movs.length === 0 ? (
              <Vacio>Sin pagos todavía.</Vacio>
            ) : (
              <table className="tabla">
                <tbody>
                  {movs.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{fecha(m.fecha)}</td>
                      <td className="text-xs text-apagado">
                        {m.billeteras?.nombre}
                        <br />
                        {MEDIOS[m.medio ?? ""] ?? ""}
                      </td>
                      <td className="der">
                        <Plata n={m.monto} />
                      </td>
                      {esDueno && (
                        <td className="der w-8">
                          <button type="button" className="text-apagado hover:text-rojo" onClick={() => void quitarPago(m)} aria-label="Borrar pago">
                            ✕
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="flex justify-between border-t border-linea px-4 py-3 text-sm font-semibold">
              <span>Falta pagar</span>
              <Plata n={compra.pendiente} className={compra.pendiente > 0 ? "text-naranja" : "text-verde"} />
            </div>
          </Tarjeta>
          <Link to={`/cuentas-corrientes/${compra.contacto_id}`} className="text-sm text-apagado hover:text-naranja">
            Ver cuenta corriente de {compra.contacto_nombre} →
          </Link>
          {esDueno && (
            <Boton variante="peligro" onClick={() => void borrar()}>
              Borrar compra
            </Boton>
          )}
        </div>
      </div>
      <FormCompra
        abierto={editar}
        compra={compra}
        renglonesIniciales={items}
        onCerrar={() => setEditar(false)}
        onGuardada={() => {
          setEditar(false);
          void recargar();
        }}
      />
      <FormMovimiento
        abierto={pagar}
        inicial={{
          tipo: "egreso",
          titulo: "Pago de compra",
          monto: Number(compra.pendiente),
          compra_id: compra.id,
          contacto_id: compra.contacto_id,
          categoria: "Pago a proveedor",
          descripcion: `Pago compra${compra.comprobante ? " " + compra.comprobante : ""}`,
        }}
        onCerrar={() => setPagar(false)}
        onGuardado={() => {
          setPagar(false);
          void recargar();
        }}
      />
    </>
  );
}
