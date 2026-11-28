import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { ESTADOS_VENTA, fecha, MEDIOS } from "../lib/format";
import type { Contacto, Movimiento, Renglon, Venta } from "../lib/tipos";
import { borrarMovimiento, FormMovimiento } from "../components/Formularios";
import { Boton, Cargando, Encabezado, ErrorMsg, Plata, Tarjeta, Vacio } from "../components/ui";
import { EstadoVenta, FormVenta } from "./Ventas";
import { compartirPdf, pdfVenta, UNIDADES } from "../lib/pdf";
import { EMPRESA } from "../lib/empresa";
import { textoVenta } from "../lib/whatsapp";
import { BotonWhatsapp } from "../components/BotonWhatsapp";

export function VentaDetalle() {
  const { id } = useParams();
  const nav = useNavigate();
  const { esDueno } = useAuth();
  const [editar, setEditar] = useState(false);
  const [cobrar, setCobrar] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, cargando, recargar } = useDatos(async () => {
    const [v, items, movs] = await Promise.all([
      supabase.from("v_ventas_saldo").select("*").eq("id", id).single(),
      supabase.from("venta_items").select("*").eq("venta_id", id).order("orden"),
      supabase.from("movimientos").select("*, billeteras(nombre)").eq("venta_id", id).order("fecha"),
    ]);
    const venta = ok(v) as Venta;
    const c = ok(await supabase.from("contactos").select("*").eq("id", venta.contacto_id).single()) as Contacto;
    return { venta, contacto: c, items: ok(items) as Renglon[], movs: ok(movs) as Movimiento[] };
  }, [id]);

  async function compartir() {
    if (!data) return;
    setErr(null);
    try {
      const { doc, nombre } = pdfVenta(data.venta, data.contacto, data.items, data.movs);
      const esPres = data.venta.estado === "presupuesto";
      await compartirPdf(doc, nombre, `${esPres ? "Presupuesto" : "Venta"} N° ${data.venta.numero} de ${EMPRESA.nombre}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function cambiarEstado(estado: string) {
    setErr(null);
    const r = await supabase.from("ventas").update({ estado }).eq("id", id);
    if (r.error) setErr(r.error.message);
    void recargar();
  }

  async function borrar() {
    if (!data) return;
    if (data.movs.length > 0) return setErr("Tiene cobros cargados. Borrá primero los cobros o anulá la venta.");
    if (!confirm(`¿Borrar la venta #${data.venta.numero}? No se puede deshacer.`)) return;
    try {
      ok(await supabase.from("ventas").delete().eq("id", id));
      nav("/ventas");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function quitarCobro(m: Movimiento) {
    if (!confirm(`¿Borrar el cobro de ${new Intl.NumberFormat("es-AR").format(m.monto)}?`)) return;
    try {
      await borrarMovimiento(m.id, m.transferencia_id);
      void recargar();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  if (cargando && !data) return <Cargando />;
  if (error || !data) return <ErrorMsg msg={error ?? "No se encontró la venta."} />;
  const { venta, contacto, items, movs } = data;
  const wa = contacto.telefono?.replace(/\D/g, "");

  return (
    <>
      <Link to="/ventas" className="mb-3 inline-block text-sm text-apagado hover:text-naranja">
        ← Ventas
      </Link>
      <Encabezado
        titulo={`Venta #${venta.numero}`}
        sub={`${fecha(venta.fecha)} · ${contacto.nombre}`}
        acciones={
          <>
            {venta.pendiente > 0 && !["presupuesto", "anulada"].includes(venta.estado) && (
              <Boton onClick={() => setCobrar(true)}>Registrar cobro</Boton>
            )}
            <Boton variante="secundario" onClick={() => void compartir()}>
              {venta.estado === "presupuesto" ? "Compartir presupuesto (PDF)" : "Compartir venta (PDF)"}
            </Boton>
            <BotonWhatsapp texto={() => textoVenta(venta, contacto, items, movs)} />
            <Boton variante="secundario" onClick={() => setEditar(true)}>
              Editar
            </Boton>
          </>
        }
      />
      <ErrorMsg msg={err} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Tarjeta>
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
                      <td className="der num whitespace-nowrap">
                        {Number(r.cantidad).toLocaleString("es-AR")}
                        {r.unidad && r.unidad !== "unidad" && <span className="ml-1 text-xs text-apagado">{UNIDADES[r.unidad]}</span>}
                      </td>
                      <td className="der">
                        <Plata n={r.precio_unitario} />
                      </td>
                      <td className="der">
                        <Plata n={r.subtotal} />
                      </td>
                    </tr>
                  ))}
                  {Number(venta.descuento) > 0 && (
                    <tr>
                      <td colSpan={3} className="der text-apagado">
                        Descuento
                      </td>
                      <td className="der">
                        −<Plata n={venta.descuento} />
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={3} className="der titulo">
                      Total
                    </td>
                    <td className="der text-lg font-semibold">
                      <Plata n={venta.total} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Tarjeta>

          <Tarjeta>
            <div className="border-b border-linea px-4 py-3">
              <h2 className="titulo text-base">Cobros</h2>
            </div>
            {movs.length === 0 ? (
              <Vacio>Sin cobros todavía.</Vacio>
            ) : (
              <table className="tabla">
                <tbody>
                  {movs.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{fecha(m.fecha)}</td>
                      <td>
                        {m.descripcion ?? "Cobro"}
                        <div className="text-xs text-apagado">
                          {m.billeteras?.nombre} · {MEDIOS[m.medio ?? ""] ?? m.medio}
                        </div>
                      </td>
                      <td className="der">
                        <Plata n={m.monto} />
                      </td>
                      <td className="der w-8">
                        {esDueno && (
                          <button type="button" className="text-apagado hover:text-rojo" onClick={() => void quitarCobro(m)} aria-label="Borrar cobro">
                            ✕
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="flex justify-between border-t border-linea px-4 py-3 text-sm">
              <span className="text-apagado">Cobrado</span>
              <Plata n={venta.cobrado} />
            </div>
            <div className="flex justify-between px-4 pb-3 text-sm font-semibold">
              <span>Falta cobrar</span>
              <Plata n={venta.pendiente} className={venta.pendiente > 0 ? "text-naranja" : "text-verde"} />
            </div>
          </Tarjeta>
        </div>

        <div className="flex flex-col gap-4">
          <Tarjeta className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="titulo text-base">Estado</h2>
              <EstadoVenta estado={venta.estado} />
            </div>
            <select className="campo" value={venta.estado} onChange={(e) => void cambiarEstado(e.target.value)}>
              {Object.entries(ESTADOS_VENTA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {venta.fecha_entrega && <p className="mt-3 text-sm text-apagado">Entrega prometida: {fecha(venta.fecha_entrega)}</p>}
          </Tarjeta>

          <Tarjeta className="p-4 text-sm">
            <h2 className="titulo mb-2 text-base">Cliente</h2>
            <Link to={`/cuentas-corrientes/${contacto.id}`} className="font-semibold hover:text-naranja">
              {contacto.nombre}
            </Link>
            {contacto.telefono && <div className="text-apagado">{contacto.telefono}</div>}
            {contacto.direccion && (
              <div className="text-apagado">
                {contacto.direccion}
                {contacto.localidad && `, ${contacto.localidad}`}
              </div>
            )}
            {wa && (
              <a
                className="mt-2 inline-block text-naranja"
                href={`https://wa.me/${wa.startsWith("54") ? wa : "549" + wa}`}
                target="_blank"
                rel="noreferrer"
              >
                Escribir por WhatsApp
              </a>
            )}
          </Tarjeta>

          {venta.notas && (
            <Tarjeta className="p-4 text-sm">
              <h2 className="titulo mb-2 text-base">Notas</h2>
              <p className="whitespace-pre-wrap text-perla">{venta.notas}</p>
            </Tarjeta>
          )}

          {esDueno && (
            <Boton variante="peligro" onClick={() => void borrar()}>
              Borrar venta
            </Boton>
          )}
        </div>
      </div>

      <FormVenta
        abierto={editar}
        venta={venta}
        renglonesIniciales={items}
        onCerrar={() => setEditar(false)}
        onGuardada={() => {
          setEditar(false);
          void recargar();
        }}
      />
      <FormMovimiento
        abierto={cobrar}
        inicial={{
          tipo: "ingreso",
          titulo: `Cobro venta #${venta.numero}`,
          monto: Number(venta.pendiente),
          venta_id: venta.id,
          contacto_id: venta.contacto_id,
          categoria: "Cobro de venta",
          descripcion: `Cobro venta #${venta.numero}`,
        }}
        onCerrar={() => setCobrar(false)}
        onGuardado={() => {
          setCobrar(false);
          void recargar();
        }}
      />
    </>
  );
}
