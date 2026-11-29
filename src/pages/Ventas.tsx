import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { ESTADOS_VENTA, fecha, hoy, MEDIOS, plata } from "../lib/format";
import { categoriaSistema, traerBilleteras } from "../lib/catalogos";
import { precioDe, type Billetera, type Contacto, type ListaPrecios, type Producto, type Renglon, type Venta } from "../lib/tipos";
import { EditorRenglones, SelectorContacto } from "../components/Formularios";
import { Boton, Buscador, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Insignia, Modal, normalizar, Pestanas, Plata, Tarjeta, Vacio } from "../components/ui";

type Filtro = "todas" | "entregar" | "entregadas" | "deben" | "presupuestos" | "anuladas";

const PARA_ENTREGAR = ["confirmada", "en_fabricacion", "lista"];

function pasa(v: Venta, f: Filtro): boolean {
  if (f === "entregar") return PARA_ENTREGAR.includes(v.estado);
  if (f === "entregadas") return v.estado === "entregada";
  if (f === "presupuestos") return v.estado === "presupuesto";
  if (f === "anuladas") return v.estado === "anulada";
  if (f === "deben") return v.pendiente > 0 && !["presupuesto", "anulada"].includes(v.estado);
  return true;
}

export function Ventas() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filtro, setFiltro] = useState<Filtro>((params.get("f") as Filtro) || "todas");
  const [buscar, setBuscar] = useState("");
  const [nueva, setNueva] = useState<false | "venta" | "presupuesto">(false);
  useEffect(() => {
    const n = params.get("nueva");
    if (n) setNueva(n === "presupuesto" ? "presupuesto" : "venta");
    const f = params.get("f") as Filtro | null;
    if (f) setFiltro(f);
  }, [params]);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, cargando, recargar } = useDatos(
    async () => ok(await supabase.from("v_ventas_saldo").select("*").order("fecha", { ascending: false }).order("numero", { ascending: false }).limit(1000)) as Venta[],
  );

  const buscadas = useMemo(() => {
    const t = normalizar(buscar);
    return (data ?? []).filter((v) => !t || normalizar(v.contacto_nombre).includes(t) || String(v.numero).includes(t));
  }, [data, buscar]);

  const lista = useMemo(() => {
    const l = buscadas.filter((v) => pasa(v, filtro));
    // Para entregar: primero las de entrega más cercana (las sin fecha al final).
    if (filtro === "entregar") l.sort((a, b) => (a.fecha_entrega ?? "9999").localeCompare(b.fecha_entrega ?? "9999") || a.numero - b.numero);
    return l;
  }, [buscadas, filtro]);

  const cuenta = (f: Filtro) => buscadas.filter((v) => pasa(v, f)).length;
  const etiqueta = (f: Filtro, t: string) => {
    const n = cuenta(f);
    return n > 0 ? `${t} (${n})` : t;
  };
  const totalPendiente = filtro === "deben" ? lista.reduce((s, v) => s + Number(v.pendiente), 0) : 0;
  const hoyTxt = hoy();

  async function marcarEntregada(v: Venta) {
    setErr(null);
    if (!confirm(`¿Marcar entregada la venta #${v.numero} de ${v.contacto_nombre}?`)) return;
    const r = await supabase.from("ventas").update({ estado: "entregada" }).eq("id", v.id);
    if (r.error) setErr(r.error.message);
    void recargar();
  }

  return (
    <>
      <Encabezado
        titulo="Ventas"
        sub={filtro === "deben" && totalPendiente > 0 ? `Falta cobrar ${plata(totalPendiente)}` : undefined}
        acciones={
          <>
            <Boton onClick={() => setNueva("venta")}>+ Venta</Boton>
            <Boton variante="secundario" onClick={() => setNueva("presupuesto")}>
              + Presupuesto
            </Boton>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto">
          <Pestanas
            valor={filtro}
            onCambio={(f) => {
              setFiltro(f);
              setParams(f === "todas" ? {} : { f });
            }}
            opciones={[
              { valor: "todas", etiqueta: "Todas" },
              { valor: "entregar", etiqueta: etiqueta("entregar", "Para entregar") },
              { valor: "entregadas", etiqueta: "Entregadas" },
              { valor: "deben", etiqueta: etiqueta("deben", "Con saldo") },
              { valor: "presupuestos", etiqueta: etiqueta("presupuestos", "Presupuestos") },
              { valor: "anuladas", etiqueta: "Anuladas" },
            ]}
          />
        </div>
        <Buscador valor={buscar} onCambio={setBuscar} placeholder="Cliente o número…" />
      </div>
      <ErrorMsg msg={error ?? err} />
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
                  <th className="hidden sm:table-cell">Entrega</th>
                  <th className="der">Total</th>
                  <th className="der">Falta cobrar</th>
                  {filtro === "entregar" && <th></th>}
                </tr>
              </thead>
              <tbody>
                {lista.map((v) => {
                  const atrasada = PARA_ENTREGAR.includes(v.estado) && !!v.fecha_entrega && v.fecha_entrega < hoyTxt;
                  return (
                    <tr key={v.id} className="clic" onClick={() => nav(`/ventas/${v.id}`)}>
                      <td className="num text-apagado">{v.numero}</td>
                      <td className="whitespace-nowrap">{fecha(v.fecha)}</td>
                      <td>
                        {v.contacto_nombre}
                        {v.fecha_entrega && PARA_ENTREGAR.includes(v.estado) && (
                          <div className={`text-xs sm:hidden ${atrasada ? "text-rojo" : "text-apagado"}`}>Entrega {fecha(v.fecha_entrega)}</div>
                        )}
                      </td>
                      <td>
                        <EstadoVenta estado={v.estado} />
                      </td>
                      <td className={`hidden whitespace-nowrap sm:table-cell ${atrasada ? "text-rojo" : "text-apagado"}`}>
                        {v.fecha_entrega ? fecha(v.fecha_entrega) : ""}
                        {atrasada && <div className="text-xs">Atrasada</div>}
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
                      {filtro === "entregar" && (
                        <td className="der">
                          <button
                            type="button"
                            className="whitespace-nowrap rounded-md border border-linea px-2 py-1 text-xs hover:border-verde hover:text-verde"
                            onClick={(e) => {
                              e.stopPropagation();
                              void marcarEntregada(v);
                            }}
                          >
                            Entregada ✓
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <FormVenta
        abierto={!!nueva}
        presupuesto={nueva === "presupuesto"}
        onCerrar={() => {
          setNueva(false);
          if (params.get("nueva")) setParams(filtro === "todas" ? {} : { f: filtro });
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
  presupuesto = false,
  onCerrar,
  onGuardada,
}: {
  abierto: boolean;
  presupuesto?: boolean;
  venta?: Venta;
  renglonesIniciales?: Renglon[];
  onCerrar: () => void;
  onGuardada: (id: number) => void;
}) {
  const [contacto, setContacto] = useState<number | null>(null);
  const [lista, setLista] = useState<ListaPrecios>("general");
  const [f, setF] = useState({ fecha: hoy(), estado: "confirmada", fecha_entrega: "", descuento: 0, notas: "", numero: "" });
  const [productos, setProductos] = useState<Producto[]>([]);
  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [pago, setPago] = useState({ monto: 0, billetera_id: 0, medio: "efectivo" });
  const [billeteras, setBilleteras] = useState<Billetera[]>([]);
  const [sugerencias, setSugerencias] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [masDatos, setMasDatos] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setMasDatos(!!venta);
    setContacto(venta?.contacto_id ?? null);
    setLista("general");
    if (venta?.contacto_id)
      void supabase
        .from("contactos")
        .select("lista_precios")
        .eq("id", venta.contacto_id)
        .single()
        .then((r) => setLista(((r.data as { lista_precios?: ListaPrecios } | null)?.lista_precios ?? "general") as ListaPrecios));
    setF({
      fecha: venta?.fecha ?? hoy(),
      estado: venta?.estado ?? (presupuesto ? "presupuesto" : "confirmada"),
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

  /** Al cambiar de cliente, los renglones con producto toman el precio de su lista. */
  function elegirCliente(id: number | null, c?: Contacto) {
    setContacto(id);
    const nueva: ListaPrecios = c?.lista_precios ?? "general";
    if (nueva !== lista) {
      setRenglones((rs) =>
        rs.map((r) => {
          const p = r.producto_id ? productos.find((x) => x.id === r.producto_id) : undefined;
          const precio = p ? precioDe(p, nueva) : null;
          return precio != null ? { ...r, precio_unitario: precio } : r;
        }),
      );
    }
    setLista(nueva);
  }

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

  const esPres = f.estado === "presupuesto";
  const titulo = venta ? `Editar ${esPres ? "presupuesto" : "venta"} #${venta.numero}` : esPres ? "Nuevo presupuesto" : "Nueva venta";
  const resumenMas = [
    f.fecha !== hoy() && `Fecha ${fecha(f.fecha)}`,
    f.fecha_entrega && `Entrega ${fecha(f.fecha_entrega)}`,
    f.descuento > 0 && `Descuento ${plata(f.descuento)}`,
    f.numero && `N° ${f.numero}`,
    !esPres && f.estado !== "confirmada" && ESTADOS_VENTA[f.estado],
  ].filter(Boolean);

  return (
    <Modal
      titulo={titulo}
      abierto={abierto}
      onCerrar={onCerrar}
      ancho="max-w-3xl"
      pie={
        <>
          <span className="mr-auto num text-lg font-semibold">{plata(total)}</span>
          <span className="hidden sm:block">
            <Boton variante="secundario" onClick={onCerrar}>
              Cancelar
            </Boton>
          </span>
          <Boton onClick={() => void guardar()} disabled={guardando}>
            {guardando ? "Guardando…" : venta ? "Guardar" : esPres ? "Guardar presupuesto" : "Guardar venta"}
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!venta && (
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-linea bg-fondo p-1">
            {[
              ["confirmada", "Venta"],
              ["presupuesto", "Presupuesto"],
            ].map(([k, t]) => (
              <button
                key={k}
                type="button"
                onClick={() => setF({ ...f, estado: k })}
                className={`rounded-md py-2 text-sm font-semibold ${(k === "presupuesto") === esPres ? "bg-naranja text-black" : "text-apagado"}`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <Campo etiqueta="Cliente" ayuda={lista === "especial" ? "Usa la lista de precios especial" : undefined}>
          <SelectorContacto modo="cliente" valor={contacto} onCambio={elegirCliente} />
        </Campo>

        <div>
          <div className="mb-2 text-sm text-apagado">Qué se vende</div>
          <EditorRenglones renglones={renglones} onCambio={setRenglones} sugerencias={sugerencias} productos={productos} lista={lista} />
        </div>

        {!venta && !esPres && (
          <div className="rounded-md border border-linea p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm text-apagado">¿Dejó seña o pagó?</span>
              {total > 0 && (
                <button type="button" className="text-sm text-naranja" onClick={() => setPago({ ...pago, monto: total })}>
                  Pagó todo
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Campo etiqueta="Monto" className="col-span-2 sm:col-span-1">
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
          </div>
        )}

        <Campo etiqueta="Notas (medidas, color, dirección de entrega…)">
          <textarea className="campo" rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        </Campo>

        <div className="rounded-md border border-linea">
          <button type="button" className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm" onClick={() => setMasDatos(!masDatos)}>
            <span>
              Más datos
              <span className="ml-2 text-xs text-apagado">{resumenMas.length ? resumenMas.join(" · ") : "fecha, entrega, descuento, N°"}</span>
            </span>
            <span className="text-apagado">{masDatos ? "▲" : "▼"}</span>
          </button>
          {masDatos && (
            <div className="grid grid-cols-2 gap-3 border-t border-linea p-3 sm:grid-cols-3">
              <Campo etiqueta="Fecha">
                <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
              </Campo>
              <Campo etiqueta="Entrega prometida">
                <input className="campo" type="date" value={f.fecha_entrega} onChange={(e) => setF({ ...f, fecha_entrega: e.target.value })} />
              </Campo>
              <Campo etiqueta="Descuento">
                <InputPlata valor={f.descuento} onCambio={(n) => setF({ ...f, descuento: n })} />
              </Campo>
              <Campo etiqueta="N° de venta" ayuda={venta ? undefined : "Vacío = automático"}>
                <input className="campo num" inputMode="numeric" placeholder="Automático" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} />
              </Campo>
              {(venta || !esPres) && (
                <Campo etiqueta="Estado" className="col-span-2 sm:col-span-1">
                  <select className="campo" value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}>
                    {Object.entries(ESTADOS_VENTA).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
            </div>
          )}
        </div>

        <ErrorMsg msg={error} />
      </div>
    </Modal>
  );
}
