import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { fecha, hoy, MEDIOS, plata } from "../lib/format";
import { categoriaSistema, traerBilleteras } from "../lib/catalogos";
import type { Billetera, Compra, Renglon } from "../lib/tipos";
import { EditorRenglones, SelectorContacto } from "../components/Formularios";
import { Boton, Buscador, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Insignia, Modal, normalizar, Pestanas, Plata, Tarjeta, Vacio } from "../components/ui";

export function Compras() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [nueva, setNueva] = useState(false);
  useEffect(() => {
    if (params.get("nueva")) setNueva(true);
  }, [params]);
  const [buscar, setBuscar] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "impagas">("todas");

  const { data, error, cargando, recargar } = useDatos(
    async () => ok(await supabase.from("v_compras_saldo").select("*").order("fecha", { ascending: false }).order("id", { ascending: false }).limit(500)) as Compra[],
  );

  const lista = useMemo(() => {
    const t = normalizar(buscar);
    return (data ?? []).filter(
      (c) =>
        (filtro === "todas" || (c.pendiente > 0 && c.estado !== "anulada")) &&
        (!t || normalizar(c.contacto_nombre).includes(t) || normalizar(c.comprobante ?? "").includes(t)),
    );
  }, [data, buscar, filtro]);

  return (
    <>
      <Encabezado titulo="Compras" acciones={<Boton onClick={() => setNueva(true)}>+ Nueva compra</Boton>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pestanas
          valor={filtro}
          onCambio={setFiltro}
          opciones={[
            { valor: "todas", etiqueta: "Todas" },
            { valor: "impagas", etiqueta: "Sin pagar" },
          ]}
        />
        <Buscador valor={buscar} onCambio={setBuscar} placeholder="Proveedor o factura…" />
      </div>
      <ErrorMsg msg={error} />
      <Tarjeta>
        {cargando && !data ? (
          <Cargando />
        ) : lista.length === 0 ? (
          <Vacio>No hay compras para mostrar.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th className="hidden sm:table-cell">Comprobante</th>
                  <th className="der">Total</th>
                  <th className="der">Falta pagar</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id} className="clic" onClick={() => nav(`/compras/${c.id}`)}>
                    <td className="whitespace-nowrap">{fecha(c.fecha)}</td>
                    <td>
                      {c.contacto_nombre}
                      {c.estado === "anulada" && (
                        <span className="ml-2">
                          <Insignia tono="rojo">Anulada</Insignia>
                        </span>
                      )}
                    </td>
                    <td className="hidden text-perla sm:table-cell">{c.comprobante}</td>
                    <td className="der">
                      <Plata n={c.total} />
                    </td>
                    <td className="der">
                      {c.estado === "anulada" ? (
                        <span className="text-apagado">—</span>
                      ) : c.pendiente > 0 ? (
                        <Plata n={c.pendiente} className="text-naranja" />
                      ) : (
                        <span className="text-xs text-verde">Pagada</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <FormCompra
        abierto={nueva}
        onCerrar={() => {
          setNueva(false);
          if (params.get("nueva")) setParams({});
        }}
        onGuardada={(id) => {
          setNueva(false);
          void recargar();
          nav(`/compras/${id}`);
        }}
      />
    </>
  );
}

export function FormCompra({
  abierto,
  compra,
  renglonesIniciales,
  onCerrar,
  onGuardada,
}: {
  abierto: boolean;
  compra?: Compra;
  renglonesIniciales?: Renglon[];
  onCerrar: () => void;
  onGuardada: (id: number) => void;
}) {
  const [contacto, setContacto] = useState<number | null>(null);
  const [f, setF] = useState({ fecha: hoy(), comprobante: "", notas: "", estado: "confirmada" });
  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [pago, setPago] = useState({ monto: 0, billetera_id: 0, medio: "efectivo" });
  const [billeteras, setBilleteras] = useState<Billetera[]>([]);
  const [sugerencias, setSugerencias] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setContacto(compra?.contacto_id ?? null);
    setF({ fecha: compra?.fecha ?? hoy(), comprobante: compra?.comprobante ?? "", notas: compra?.notas ?? "", estado: compra?.estado ?? "confirmada" });
    setRenglones(renglonesIniciales?.length ? renglonesIniciales.map((r) => ({ ...r })) : [{ descripcion: "", cantidad: 1, precio_unitario: 0 }]);
    void traerBilleteras().then((b) => {
      const bs = b.filter((x) => x.activa);
      setBilleteras(bs);
      setPago({ monto: 0, billetera_id: bs[0]?.id ?? 0, medio: "efectivo" });
    });
    void supabase
      .from("compra_items")
      .select("descripcion")
      .order("id", { ascending: false })
      .limit(300)
      .then((r) => setSugerencias([...new Set((r.data ?? []).map((x: { descripcion: string }) => x.descripcion))]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const total = renglones.reduce((s, r) => s + (r.cantidad || 0) * (r.precio_unitario || 0), 0);

  async function guardar() {
    const validos = renglones.filter((r) => r.descripcion.trim());
    if (!contacto) return setError("Elegí el proveedor.");
    if (validos.length === 0) return setError("Agregá al menos un renglón.");
    setGuardando(true);
    setError(null);
    try {
      const datos = { fecha: f.fecha, contacto_id: contacto, comprobante: f.comprobante || null, notas: f.notas || null, estado: f.estado };
      let id = compra?.id;
      if (id) {
        ok(await supabase.from("compras").update(datos).eq("id", id));
        ok(await supabase.from("compra_items").delete().eq("compra_id", id));
      } else {
        id = (ok(await supabase.from("compras").insert(datos).select("id").single()) as { id: number }).id;
      }
      ok(
        await supabase.from("compra_items").insert(
          validos.map((r, i) => ({ compra_id: id, descripcion: r.descripcion.trim(), cantidad: r.cantidad || 1, precio_unitario: r.precio_unitario || 0, orden: i })),
        ),
      );
      if (!compra && pago.monto > 0) {
        const cat = await categoriaSistema("Pago a proveedor", "egreso");
        ok(
          await supabase.from("movimientos").insert({
            fecha: f.fecha,
            tipo: "egreso",
            billetera_id: pago.billetera_id,
            monto: pago.monto,
            medio: pago.medio,
            categoria_id: cat,
            compra_id: id,
            descripcion: `Pago compra${f.comprobante ? " " + f.comprobante : ""}`,
          }),
        );
      }
      onGuardada(id!);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={compra ? "Editar compra" : "Nueva compra"} abierto={abierto} onCerrar={onCerrar} ancho="max-w-3xl">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Proveedor" className="sm:col-span-2">
            <SelectorContacto modo="proveedor" valor={contacto} onCambio={setContacto} />
          </Campo>
          <Campo etiqueta="Fecha">
            <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </Campo>
          <Campo etiqueta="Factura / remito">
            <input className="campo" value={f.comprobante} onChange={(e) => setF({ ...f, comprobante: e.target.value })} />
          </Campo>
          {compra && (
            <Campo etiqueta="Estado">
              <select className="campo" value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}>
                <option value="confirmada">Confirmada</option>
                <option value="anulada">Anulada</option>
              </select>
            </Campo>
          )}
        </div>
        <div>
          <div className="mb-2 text-sm text-apagado">Qué se compró</div>
          <EditorRenglones renglones={renglones} onCambio={setRenglones} sugerencias={sugerencias} />
        </div>
        <Campo etiqueta="Notas">
          <textarea className="campo" rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        </Campo>
        <div className="flex items-center justify-between rounded-md bg-panel-2 px-4 py-3">
          <span className="titulo">Total</span>
          <span className="num text-xl font-semibold">{plata(total)}</span>
        </div>
        {!compra && (
          <div className="rounded-md border border-linea p-3">
            <div className="mb-2 text-sm text-apagado">¿Se pagó ahora? (opcional, si queda a cuenta dejalo en 0)</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo etiqueta="Monto pagado">
                <InputPlata valor={pago.monto} onCambio={(n) => setPago({ ...pago, monto: n })} />
              </Campo>
              <Campo etiqueta="Sale de">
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
                Pagué todo ({plata(total)})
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
            {compra ? "Guardar cambios" : "Guardar compra"}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
