import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { ESTADOS_VENTA, fecha, hoy, MEDIOS, plata } from "../lib/format";
import { categoriaSistema, traerBilleteras } from "../lib/catalogos";
import type { Billetera, Producto, Renglon, Venta } from "../lib/tipos";
import { EditorRenglones, SelectorContacto } from "../components/Formularios";
import { Boton, Buscador, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Insignia, Modal, normalizar, Pestanas, Plata, Tarjeta, Vacio } from "../components/ui";

type Filtro = "curso" | "todas" | "presupuestos" | "deben";

export function Ventas() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [buscar, setBuscar] = useState("");
  const [nueva, setNueva] = useState(params.get("nueva") === "1");

  const { data, error, cargando, recargar } = useDatos(
    async () => ok(await supabase.from("v_ventas_saldo").select("*").order("fecha", { ascending: false }).order("numero", { ascending: false }).limit(500)) as Venta[],
  );

  const lista = useMemo(() => {
    const t = normalizar(buscar);
    return (data ?? []).filter((v) => {
      if (filtro === "curso" && !["confirmada", "en_fabricacion", "lista"].includes(v.estado)) return false;
      if (filtro === "presupuestos" && v.estado !== "presupuesto") return false;
      if (filtro === "deben" && (v.pendiente <= 0 || ["presupuesto", "anulada"].includes(v.estado))) return false;
      return !t || normalizar(v.contacto_nombre).includes(t) || String(v.numero).includes(t);
    });
  }, [data, filtro, buscar]);

  return (
    <>
      <Encabezado titulo="Ventas" acciones={<Boton onClick={() => setNueva(true)}>+ Nueva venta</Boton>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pestanas
          valor={filtro}
          onCambio={setFiltro}
          opciones={[
            { valor: "todas", etiqueta: "Todas" },
            { valor: "curso", etiqueta: "En curso" },
            { valor: "deben", etiqueta: "Con saldo" },
            { valor: "presupuestos", etiqueta: "Presupuestos" },
          ]}
        />
        <Buscador valor={buscar} onCambio={setBuscar} placeholder="Cliente o número…" />
      </div>
      <ErrorMsg msg={error} />
      <Tarjeta>
        {cargando && !data ? (
          <Cargando />
        ) : lista.length === 0 ? (
          <Vacio>No hay ventas para mostrar.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th className="der">Total</th>
                  <th className="der">Falta cobrar</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((v) => (
                  <tr key={v.id} className="clic" onClick={() => nav(`/ventas/${v.id}`)}>
                    <td className="num text-apagado">{v.numero}</td>
                    <td className="whitespace-nowrap">{fecha(v.fecha)}</td>
                    <td>{v.contacto_nombre}</td>
                    <td>
                      <EstadoVenta estado={v.estado} />
                    </td>
                    <td className="der">
                      <Plata n={v.total} />
                    </td>
                    <td className="der">
                      {["presupuesto", "anulada"].includes(v.estado) ? (
                        <span className="text-apagado">—</span>
                      ) : v.pendiente > 0 ? (
                        <Plata n={v.pendiente} className="text-naranja" />
                      ) : (
                        <span className="text-xs text-verde">Cobrada</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <FormVenta
        abierto={nueva}
        onCerrar={() => {
          setNueva(false);
          if (params.get("nueva")) setParams({});
        }}
        onGuardada={(id) => {
          setNueva(false);
          void recargar();
          nav(`/ventas/${id}`);
        }}
      />
    </>
  );
}

export function EstadoVenta({ estado }: { estado: string }) {
  const tono = estado === "entregada" ? "verde" : estado === "anulada" ? "rojo" : estado === "presupuesto" ? "gris" : "naranja";
  return <Insignia tono={tono}>{ESTADOS_VENTA[estado] ?? estado}</Insignia>;
}

/** Alta y edición de venta. Al crear, permite registrar la seña o el pago en el mismo paso. */
export function FormVenta({
  abierto,
  venta,
  renglonesIniciales,
  onCerrar,
  onGuardada,
}: {
  abierto: boolean;
  venta?: Venta;
  renglonesIniciales?: Renglon[];
  onCerrar: () => void;
  onGuardada: (id: number) => void;
}) {
  const [contacto, setContacto] = useState<number | null>(null);
  const [f, setF] = useState({ fecha: hoy(), estado: "confirmada", fecha_entrega: "", descuento: 0, notas: "", numero: "" });
  const [productos, setProductos] = useState<Producto[]>([]);
  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [pago, setPago] = useState({ monto: 0, billetera_id: 0, medio: "efectivo" });
  const [billeteras, setBilleteras] = useState<Billetera[]>([]);
  const [sugerencias, setSugerencias] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setContacto(venta?.contacto_id ?? null);
    setF({
      fecha: venta?.fecha ?? hoy(),
      estado: venta?.estado ?? "confirmada",
      fecha_entrega: venta?.fecha_entrega ?? "",
      descuento: Number(venta?.descuento ?? 0),
      notas: venta?.notas ?? "",
      numero: venta ? String(venta.numero) : "",
    });
    void supabase
      .from("productos")
      .select("*")
      .order("orden")
      .then((r) => setProductos((r.data ?? []) as Producto[]));
    setRenglones(renglonesIniciales?.length ? renglonesIniciales.map((r) => ({ ...r })) : [{ descripcion: "", cantidad: 1, precio_unitario: 0, unidad: "unidad", producto_id: null }]);
    void traerBilleteras().then((b) => {
      const bs = b.filter((x) => x.activa);
      setBilleteras(bs);
      setPago({ monto: 0, billetera_id: bs[0]?.id ?? 0, medio: "efectivo" });
    });
    void supabase
      .from("venta_items")
      .select("descripcion")
      .order("id", { ascending: false })
      .limit(300)
      .then((r) => setSugerencias([...new Set((r.data ?? []).map((x: { descripcion: string }) => x.descripcion))]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const subtotal = renglones.reduce((s, r) => s + (r.cantidad || 0) * (r.precio_unitario || 0), 0);
  const total = Math.max(subtotal - f.descuento, 0);

  async function guardar() {
    const validos = renglones.filter((r) => r.descripcion.trim());
    if (!contacto) return setError("Elegí el cliente.");
    if (validos.length === 0) return setError("Agregá al menos un renglón.");
    if (pago.monto > 0 && !pago.billetera_id) return setError("Elegí a qué billetera entra el pago.");
    const numero = f.numero.trim() ? Number(f.numero.replace(/\D/g, "")) : null;
    if (f.numero.trim() && !numero) return setError("El número de venta tiene que ser un número.");
    setGuardando(true);
    setError(null);
    try {
      const datos: Record<string, unknown> = {
        fecha: f.fecha,
        contacto_id: contacto,
        estado: f.estado,
        fecha_entrega: f.fecha_entrega || null,
        descuento: f.descuento,
        notas: f.notas || null,
      };
      if (numero) datos.numero = numero;
      let id = venta?.id;
      if (id) {
        ok(await supabase.from("ventas").update(datos).eq("id", id));
        ok(await supabase.from("venta_items").delete().eq("venta_id", id));
      } else {
        id = (ok(await supabase.from("ventas").insert(datos).select("id").single()) as { id: number }).id;
      }
      ok(
        await supabase.from("venta_items").insert(
          validos.map((r, i) => ({
            venta_id: id,
            descripcion: r.descripcion.trim(),
            cantidad: r.cantidad || 1,
            precio_unitario: r.precio_unitario || 0,
            producto_id: r.producto_id ?? null,
            unidad: r.unidad ?? "unidad",
            orden: i,
          })),
        ),
      );
      if (!venta && pago.monto > 0) {
        const cat = await categoriaSistema("Cobro de venta", "ingreso");
        ok(
          await supabase.from("movimientos").insert({
            fecha: f.fecha,
            tipo: "ingreso",
            billetera_id: pago.billetera_id,
            monto: pago.monto,
            medio: pago.medio,
            categoria_id: cat,
            venta_id: id,
            descripcion: pago.monto < total ? "Seña" : "Pago",
          }),
        );
      }
      onGuardada(id!);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg.includes("ventas_numero_key") ? "Ya hay otra venta con ese número." : msg);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={venta ? `Editar venta #${venta.numero}` : "Nueva venta"} abierto={abierto} onCerrar={onCerrar} ancho="max-w-3xl">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Cliente" className="sm:col-span-2">
            <SelectorContacto modo="cliente" valor={contacto} onCambio={setContacto} />
          </Campo>
          <Campo etiqueta="Fecha">
            <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </Campo>
          <Campo etiqueta="Estado">
            <select className="campo" value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}>
              {Object.entries(ESTADOS_VENTA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Entrega prometida">
            <input className="campo" type="date" value={f.fecha_entrega} onChange={(e) => setF({ ...f, fecha_entrega: e.target.value })} />
          </Campo>
          <Campo etiqueta="Descuento">
            <InputPlata valor={f.descuento} onCambio={(n) => setF({ ...f, descuento: n })} />
          </Campo>
          <Campo etiqueta="N° de venta" ayuda={venta ? undefined : "Vacío = el siguiente. Para ventas viejas, poné su número."}>
            <input className="campo num" inputMode="numeric" placeholder="Automático" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} />
          </Campo>
        </div>

        <div>
          <div className="mb-2 text-sm text-apagado">Qué se vende</div>
          <EditorRenglones renglones={renglones} onCambio={setRenglones} sugerencias={sugerencias} productos={productos} />
        </div>

        <Campo etiqueta="Notas (medidas, color, dirección de entrega…)">
          <textarea className="campo" rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        </Campo>

        <div className="flex items-center justify-between rounded-md bg-panel-2 px-4 py-3">
          <span className="titulo">Total</span>
          <span className="num text-xl font-semibold">{plata(total)}</span>
        </div>

        {!venta && f.estado !== "presupuesto" && (
          <div className="rounded-md border border-linea p-3">
            <div className="mb-2 text-sm text-apagado">Seña o pago ahora (opcional)</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo etiqueta="Monto">
                <InputPlata valor={pago.monto} onCambio={(n) => setPago({ ...pago, monto: n })} />
              </Campo>
              <Campo etiqueta="Entra a">
                <select className="campo" value={pago.billetera_id} onChange={(e) => setPago({ ...pago, billetera_id: Number(e.target.value) })}>
                  {billeteras.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Medio">
                <select className="campo" value={pago.medio} onChange={(e) => setPago({ ...pago, medio: e.target.value })}>
                  {Object.entries(MEDIOS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Campo>
            </div>
            {total > 0 && (
              <button type="button" className="mt-2 text-xs text-naranja" onClick={() => setPago({ ...pago, monto: total })}>
                Pagó todo ({plata(total)})
              </button>
            )}
          </div>
        )}

        <ErrorMsg msg={error} />
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={() => void guardar()} disabled={guardando}>
            {venta ? "Guardar cambios" : "Guardar venta"}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
