import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { fecha, hoy } from "../lib/format";
import type { Contacto, MovimientoCC, Venta } from "../lib/tipos";
import { CobroImputado } from "../components/CobroImputado";
import { compartirPdf, pdfEstadoCuenta } from "../lib/pdf";
import { textoEstadoCuenta } from "../lib/whatsapp";
import { BotonWhatsapp } from "../components/BotonWhatsapp";
import { EMPRESA } from "../lib/empresa";
import { FormContacto, FormMovimiento, type MovimientoInicial } from "../components/Formularios";
import { Boton, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Insignia, Modal, Plata, Tarjeta, Vacio } from "../components/ui";
import { SaldoTexto } from "./Contactos";
import { CuentaPlegarte } from "../components/CuentaPlegarte";

/** Ficha del contacto con su cuenta corriente (ventas, compras, cobros, pagos y ajustes). */
export function CuentaContacto() {
  const { id } = useParams();
  const { esDueno } = useAuth();
  const [editar, setEditar] = useState(false);
  const [mov, setMov] = useState<MovimientoInicial | null>(null);
  const [imputar, setImputar] = useState<"cobro" | "pago" | null>(null);
  const [ajuste, setAjuste] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, cargando, recargar } = useDatos(async () => {
    const [c, m, vp] = await Promise.all([
      supabase.from("contactos").select("*").eq("id", id).single(),
      supabase.from("v_cc_movimientos").select("*").eq("contacto_id", id).order("fecha").order("origen_id"),
      supabase.from("v_ventas_saldo").select("*").eq("contacto_id", id).gt("pendiente", 0).not("estado", "in", "(presupuesto,anulada)").order("fecha"),
    ]);
    const movs = ok(m) as MovimientoCC[];
    let acum = 0;
    const conSaldo = movs.map((x) => ({ ...x, saldo: (acum += Number(x.importe)) }));
    return { contacto: ok(c) as Contacto, movs: conSaldo.reverse(), saldo: acum, ventasPendientes: ok(vp) as Venta[] };
  }, [id]);

  async function borrarAjuste(ajusteId: number) {
    if (!confirm("¿Borrar este ajuste?")) return;
    const r = await supabase.from("cc_ajustes").delete().eq("id", ajusteId);
    if (r.error) setErr(r.error.message);
    void recargar();
  }

  if (cargando && !data) return <Cargando />;
  if (error || !data) return <ErrorMsg msg={error ?? "No se encontró el contacto."} />;
  const { contacto: c, movs, saldo, ventasPendientes } = data;

  async function compartir() {
    setErr(null);
    try {
      const { doc, nombre } = pdfEstadoCuenta(c, saldo, ventasPendientes, [...movs].reverse());
      await compartirPdf(doc, nombre, `Estado de cuenta de ${c.nombre} en ${EMPRESA.nombre}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  const enlace = (m: MovimientoCC) =>
    m.origen === "venta" ? `/ventas/${m.origen_id}` : m.origen === "compra" ? `/compras/${m.origen_id}` : null;

  return (
    <>
      <Link to="/cuentas-corrientes" className="mb-3 inline-block text-sm text-apagado hover:text-naranja">
        ← Cuentas corrientes
      </Link>
      <Encabezado
        titulo={c.nombre}
        sub={[c.es_cliente && "Cliente", c.es_proveedor && "Proveedor"].filter(Boolean).join(" y ")}
        acciones={
          <>
            {c.es_cliente && (
              <Boton onClick={() => setImputar("cobro")}>
                Registrar cobro
              </Boton>
            )}
            {c.es_proveedor && (
              <Boton variante={c.es_cliente ? "secundario" : "primario"} onClick={() => setImputar("pago")}>
                Registrar pago
              </Boton>
            )}
            <Boton variante="secundario" onClick={() => void compartir()}>
              Compartir estado de cuenta (PDF)
            </Boton>
            <BotonWhatsapp texto={() => textoEstadoCuenta(c, saldo, ventasPendientes)} />
            <Boton variante="secundario" onClick={() => setEditar(true)}>
              Editar datos
            </Boton>
          </>
        }
      />
      <ErrorMsg msg={err} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4">
          <Tarjeta className="p-4">
            <div className="text-xs uppercase tracking-wider text-apagado">Saldo</div>
            <div className="mt-1 text-2xl font-semibold">
              <SaldoTexto saldo={saldo} />
            </div>
          </Tarjeta>
          <Tarjeta className="p-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {c.telefono && (
                <>
                  <dt className="text-apagado">Teléfono</dt>
                  <dd>{c.telefono}</dd>
                </>
              )}
              {c.email && (
                <>
                  <dt className="text-apagado">Mail</dt>
                  <dd className="truncate">{c.email}</dd>
                </>
              )}
              {c.direccion && (
                <>
                  <dt className="text-apagado">Dirección</dt>
                  <dd>
                    {c.direccion}
                    {c.localidad && `, ${c.localidad}`}
                  </dd>
                </>
              )}
              {c.cuit && (
                <>
                  <dt className="text-apagado">CUIT</dt>
                  <dd>{c.cuit}</dd>
                </>
              )}
              {c.rubro && (
                <>
                  <dt className="text-apagado">Rubro</dt>
                  <dd>{c.rubro}</dd>
                </>
              )}
            </dl>
            {c.notas && <p className="mt-3 whitespace-pre-wrap text-perla">{c.notas}</p>}
            {!c.activo && (
              <div className="mt-2">
                <Insignia tono="rojo">Inactivo</Insignia>
              </div>
            )}
          </Tarjeta>
          {ventasPendientes.length > 0 && (
            <Tarjeta>
              <div className="border-b border-linea px-4 py-3">
                <h2 className="titulo text-base">Ventas con saldo</h2>
              </div>
              <ul className="divide-y divide-linea text-sm">
                {ventasPendientes.map((v) => (
                  <li key={v.id}>
                    <Link to={`/ventas/${v.id}`} className="flex items-center justify-between px-4 py-2 hover:text-naranja">
                      <span>
                        Venta #{v.numero}
                        <span className="ml-2 text-xs text-apagado">{fecha(v.fecha)}</span>
                      </span>
                      <Plata n={v.pendiente} className="text-naranja" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
          <Boton variante="secundario" onClick={() => setAjuste(true)}>
            Cargar saldo inicial o ajuste
          </Boton>
        </div>

        <Tarjeta className="lg:col-span-2">
          <div className="border-b border-linea px-4 py-3">
            <h2 className="titulo text-base">Movimientos</h2>
          </div>
          {movs.length === 0 ? (
            <Vacio>Sin movimientos.</Vacio>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Concepto</th>
                    <th className="der">Debe</th>
                    <th className="der">Haber</th>
                    <th className="der">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {movs.map((m) => {
                    const link = enlace(m);
                    const imp = Number(m.importe);
                    return (
                      <tr key={`${m.origen}-${m.origen_id}`}>
                        <td className="whitespace-nowrap">{fecha(m.fecha)}</td>
                        <td>
                          {link ? (
                            <Link to={link} className="hover:text-naranja">
                              {m.concepto}
                            </Link>
                          ) : (
                            m.concepto
                          )}
                          {m.origen === "ajuste" && esDueno && (
                            <button type="button" className="ml-2 text-xs text-apagado hover:text-rojo" onClick={() => void borrarAjuste(m.origen_id)}>
                              borrar
                            </button>
                          )}
                        </td>
                        <td className="der">{imp > 0 ? <Plata n={imp} /> : ""}</td>
                        <td className="der">{imp < 0 ? <Plata n={-imp} /> : ""}</td>
                        <td className="der">
                          <Plata n={m.saldo} color />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-linea px-4 py-3 text-xs text-apagado">
            Debe = nos debe más (ventas, pagos que hicimos). Haber = le debemos más o nos pagó (compras, cobros). Saldo verde: nos debe; rojo: le
            debemos.
          </p>
        </Tarjeta>
        {/^plegarte/i.test(c.nombre.trim()) && <CuentaPlegarte saldoAca={saldo} />}
      </div>

      <FormContacto
        abierto={editar}
        modo={c.es_cliente ? "cliente" : "proveedor"}
        inicial={c}
        onCerrar={() => setEditar(false)}
        onGuardado={() => {
          setEditar(false);
          void recargar();
        }}
      />
      {mov && (
        <FormMovimiento
          abierto
          inicial={mov}
          onCerrar={() => setMov(null)}
          onGuardado={() => {
            setMov(null);
            void recargar();
          }}
        />
      )}
      {imputar && (
        <CobroImputado
          abierto
          contacto={c}
          tipo={imputar}
          onCerrar={() => setImputar(null)}
          onGuardado={() => {
            setImputar(null);
            void recargar();
          }}
        />
      )}
      <FormAjuste
        abierto={ajuste}
        contactoId={c.id}
        onCerrar={() => setAjuste(false)}
        onGuardado={() => {
          setAjuste(false);
          void recargar();
        }}
      />
    </>
  );
}

function FormAjuste({ abierto, contactoId, onCerrar, onGuardado }: { abierto: boolean; contactoId: number; onCerrar: () => void; onGuardado: () => void }) {
  const [f, setF] = useState({ fecha: hoy(), monto: 0, sentido: "nos_debe", descripcion: "Saldo inicial" });
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (!f.monto) return setError("Poné el monto.");
    if (!f.descripcion.trim()) return setError("Poné un detalle.");
    const r = await supabase.from("cc_ajustes").insert({
      fecha: f.fecha,
      contacto_id: contactoId,
      monto: f.sentido === "nos_debe" ? f.monto : -f.monto,
      descripcion: f.descripcion.trim(),
    });
    if (r.error) return setError(r.error.message);
    setF({ fecha: hoy(), monto: 0, sentido: "nos_debe", descripcion: "Saldo inicial" });
    onGuardado();
  }

  return (
    <Modal titulo="Saldo inicial o ajuste" abierto={abierto} onCerrar={onCerrar}>
      <p className="mb-3 text-sm text-apagado">
        Para deudas que vienen de antes de usar la app, o para corregir el saldo. No mueve la caja.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Sentido" className="sm:col-span-2">
          <select className="campo" value={f.sentido} onChange={(e) => setF({ ...f, sentido: e.target.value })}>
            <option value="nos_debe">Nos debe (suma a su deuda)</option>
            <option value="le_debemos">Le debemos (resta a su deuda)</option>
          </select>
        </Campo>
        <Campo etiqueta="Monto">
          <InputPlata valor={f.monto} onCambio={(n) => setF({ ...f, monto: n })} />
        </Campo>
        <Campo etiqueta="Fecha">
          <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
        <Campo etiqueta="Detalle" className="sm:col-span-2">
          <input className="campo" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} />
        </Campo>
      </div>
      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Boton variante="secundario" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton onClick={() => void guardar()}>Guardar</Boton>
      </div>
    </Modal>
  );
}
