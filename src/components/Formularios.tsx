import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { ok, traducirError } from "../lib/useDatos";
import { hoy, MEDIOS, plata } from "../lib/format";
import { categoriaSistema, traerBilleteras, traerCategorias, traerContactos } from "../lib/catalogos";
import { precioDe, type Billetera, type Categoria, type Contacto, type ListaPrecios, type Producto, type Renglon } from "../lib/tipos";
import { Boton, Campo, ErrorMsg, InputPlata, Modal, normalizar } from "./ui";

/* ───────────── Selector de contacto con alta rápida ───────────── */
export function SelectorContacto({
  modo,
  valor,
  onCambio,
}: {
  modo: "cliente" | "proveedor";
  valor: number | null;
  onCambio: (id: number | null, c?: Contacto) => void;
}) {
  const [lista, setLista] = useState<Contacto[]>([]);
  const [txt, setTxt] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState(false);

  useEffect(() => {
    void traerContactos(modo).then((l) => setLista(l.filter((c) => c.activo)));
  }, [modo]);

  const elegido = lista.find((c) => c.id === valor);
  const filtrados = useMemo(() => {
    const t = normalizar(txt);
    return lista.filter((c) => !t || normalizar(c.nombre).includes(t) || (c.telefono ?? "").includes(t)).slice(0, 30);
  }, [lista, txt]);

  return (
    <div className="relative">
      <input
        className="campo"
        placeholder={modo === "cliente" ? "Buscar cliente…" : "Buscar proveedor…"}
        value={abierto ? txt : (elegido?.nombre ?? "")}
        onFocus={() => {
          setAbierto(true);
          setTxt("");
        }}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onChange={(e) => setTxt(e.target.value)}
      />
      {abierto && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-linea bg-panel-2 shadow-xl">
          {filtrados.map((c) => (
            <button
              key={c.id}
              type="button"
              className="block w-full px-3 py-2 text-left text-sm hover:bg-panel hover:text-naranja"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onCambio(c.id, c);
                setAbierto(false);
              }}
            >
              {c.nombre}
              {c.telefono && <span className="ml-2 text-xs text-apagado">{c.telefono}</span>}
            </button>
          ))}
          <button
            type="button"
            className="block w-full border-t border-linea px-3 py-2 text-left text-sm text-naranja hover:bg-panel"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setNuevo(true);
              setAbierto(false);
            }}
          >
            + Nuevo {modo}
            {txt && `: "${txt}"`}
          </button>
        </div>
      )}
      <FormContacto
        abierto={nuevo}
        modo={modo}
        inicial={{ nombre: txt }}
        onCerrar={() => setNuevo(false)}
        onGuardado={(c) => {
          setLista((l) => [...l, c].sort((a, b) => a.nombre.localeCompare(b.nombre)));
          onCambio(c.id, c);
          setNuevo(false);
        }}
      />
    </div>
  );
}

/* ───────────── Alta / edición de contacto ───────────── */
export function FormContacto({
  abierto,
  modo,
  inicial,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  modo: "cliente" | "proveedor";
  inicial?: Partial<Contacto>;
  onCerrar: () => void;
  onGuardado: (c: Contacto) => void;
}) {
  const vacio: Partial<Contacto> = { es_cliente: modo === "cliente", es_proveedor: modo === "proveedor", activo: true };
  const [f, setF] = useState<Partial<Contacto>>({ ...vacio, ...inicial });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierto) {
      setF({ ...vacio, ...inicial });
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const set = (k: keyof Contacto, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  async function guardar() {
    if (!f.nombre?.trim()) return setError("Poné el nombre.");
    if (!f.es_cliente && !f.es_proveedor) return setError("Tiene que ser cliente, proveedor o las dos cosas.");
    setGuardando(true);
    const datos = {
      nombre: f.nombre.trim(),
      es_cliente: f.es_cliente,
      es_proveedor: f.es_proveedor,
      telefono: f.telefono || null,
      email: f.email || null,
      direccion: f.direccion || null,
      localidad: f.localidad || null,
      cuit: f.cuit || null,
      rubro: f.rubro || null,
      notas: f.notas || null,
      activo: f.activo ?? true,
      lista_precios: f.lista_precios ?? "general",
    };
    const r = f.id
      ? await supabase.from("contactos").update(datos).eq("id", f.id).select().single()
      : await supabase.from("contactos").insert(datos).select().single();
    setGuardando(false);
    if (r.error) return setError(traducirError(r.error.message));
    onGuardado(r.data as Contacto);
  }

  return (
    <Modal titulo={f.id ? "Editar contacto" : `Nuevo ${modo}`} abierto={abierto} onCerrar={onCerrar}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre o razón social" className="sm:col-span-2">
          <input className="campo" autoFocus value={f.nombre ?? ""} onChange={(e) => set("nombre", e.target.value)} />
        </Campo>
        <Campo etiqueta="Teléfono / WhatsApp">
          <input className="campo" inputMode="tel" value={f.telefono ?? ""} onChange={(e) => set("telefono", e.target.value)} />
        </Campo>
        <Campo etiqueta="Mail">
          <input className="campo" type="email" value={f.email ?? ""} onChange={(e) => set("email", e.target.value)} />
        </Campo>
        <Campo etiqueta="Dirección">
          <input className="campo" value={f.direccion ?? ""} onChange={(e) => set("direccion", e.target.value)} />
        </Campo>
        <Campo etiqueta="Localidad">
          <input className="campo" value={f.localidad ?? ""} onChange={(e) => set("localidad", e.target.value)} />
        </Campo>
        <Campo etiqueta="CUIT / DNI">
          <input className="campo" value={f.cuit ?? ""} onChange={(e) => set("cuit", e.target.value)} />
        </Campo>
        <Campo etiqueta="Rubro (proveedores)">
          <input
            className="campo"
            placeholder="Madera, hierro, pintura…"
            value={f.rubro ?? ""}
            onChange={(e) => set("rubro", e.target.value)}
          />
        </Campo>
        <Campo etiqueta="Lista de precios">
          <select className="campo" value={f.lista_precios ?? "general"} onChange={(e) => set("lista_precios", e.target.value)}>
            <option value="general">General (clientes)</option>
            <option value="especial">Especial (Plegarte)</option>
          </select>
        </Campo>
        <Campo etiqueta="Notas" className="sm:col-span-2">
          <textarea className="campo" rows={2} value={f.notas ?? ""} onChange={(e) => set("notas", e.target.value)} />
        </Campo>
        <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!f.es_cliente} onChange={(e) => set("es_cliente", e.target.checked)} /> Es cliente
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!f.es_proveedor} onChange={(e) => set("es_proveedor", e.target.checked)} /> Es proveedor
          </label>
          {f.id && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={f.activo ?? true} onChange={(e) => set("activo", e.target.checked)} /> Activo
            </label>
          )}
        </div>
      </div>
      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Boton variante="secundario" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton onClick={() => void guardar()} disabled={guardando}>
          Guardar
        </Boton>
      </div>
    </Modal>
  );
}

/* ───────────── Renglones de venta / compra ───────────── */
const UNIDAD_CANT: Record<string, string> = { unidad: "", metro_lineal: "metros", m2: "m²" };

export function EditorRenglones({
  renglones,
  onCambio,
  sugerencias = [],
  productos = [],
  lista = "general",
}: {
  renglones: Renglon[];
  onCambio: (r: Renglon[]) => void;
  sugerencias?: string[];
  productos?: Producto[];
  lista?: ListaPrecios;
}) {
  const porNombre = useMemo(() => new Map(productos.map((p) => [normalizar(p.nombre), p])), [productos]);
  const opciones = useMemo(
    () => [...new Set([...productos.filter((p) => p.activo).map((p) => p.nombre), ...sugerencias])],
    [productos, sugerencias],
  );
  const [foco, setFoco] = useState<number | null>(null);
  const set = (i: number, cambios: Partial<Renglon>) => onCambio(renglones.map((r, j) => (j === i ? { ...r, ...cambios } : r)));
  const elegir = (i: number, nombre: string) => {
    cambiarDescripcion(i, nombre);
    setFoco(null);
  };
  const opcionesPara = (txt: string) => {
    const t = normalizar(txt);
    const l = t ? opciones.filter((o) => normalizar(o).includes(t)) : productos.filter((p) => p.activo).map((p) => p.nombre);
    return l.filter((o) => normalizar(o) !== t).slice(0, 8);
  };
  const cambiarDescripcion = (i: number, txt: string) => {
    const p = porNombre.get(normalizar(txt));
    if (p) set(i, { descripcion: p.nombre, producto_id: p.id, unidad: p.unidad, precio_unitario: precioDe(p, lista) ?? Number(renglones[i].precio_unitario ?? 0) });
    else set(i, { descripcion: txt, producto_id: null, unidad: renglones[i].producto_id ? "unidad" : renglones[i].unidad });
  };
  const total = renglones.reduce((s, r) => s + (r.cantidad || 0) * (r.precio_unitario || 0), 0);
  return (
    <div className="flex flex-col gap-2">
      {renglones.map((r, i) => {
        const unidadTxt = UNIDAD_CANT[r.unidad ?? "unidad"];
        return (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border border-linea p-2 sm:grid-cols-[1fr_6.5rem_9rem_auto] sm:border-0 sm:p-0">
            <div className="relative col-span-2 sm:col-span-1">
              <input
                className="campo"
                placeholder={productos.length ? "Tocá para elegir un producto o escribí" : "Descripción"}
                value={r.descripcion}
                autoComplete="off"
                onFocus={() => setFoco(i)}
                onBlur={() => window.setTimeout(() => setFoco((x) => (x === i ? null : x)), 150)}
                onChange={(e) => {
                  cambiarDescripcion(i, e.target.value);
                  setFoco(i);
                }}
              />
              {foco === i && opcionesPara(r.descripcion).length > 0 && (
                <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-linea bg-panel-2 shadow-xl">
                  {opcionesPara(r.descripcion).map((o) => {
                    const p = porNombre.get(normalizar(o));
                    const precio = p ? precioDe(p, lista) : null;
                    return (
                      <li key={o}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-panel active:bg-panel"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => elegir(i, o)}
                        >
                          <span>{o}</span>
                          {p && <span className="num shrink-0 text-xs text-apagado">{precio != null ? plata(precio) + (p.unidad === "metro_lineal" ? "/m" : p.unidad === "m2" ? "/m²" : "") : "sin precio"}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="flex gap-2 sm:contents">
              <div className="relative w-28 sm:w-auto">
                <input
                  className={`campo num text-right ${unidadTxt ? "pr-14" : ""}`}
                  inputMode="decimal"
                  aria-label="Cantidad"
                  value={r.cantidad}
                  onChange={(e) => set(i, { cantidad: Number(e.target.value.replace(",", ".")) || 0 })}
                />
                {unidadTxt && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-apagado">{unidadTxt}</span>}
              </div>
              <InputPlata valor={r.precio_unitario} onCambio={(n) => set(i, { precio_unitario: n })} placeholder={unidadTxt ? `Precio x ${unidadTxt === "metros" ? "metro" : "m²"}` : "Precio unit."} />
            </div>
            <button
              type="button"
              className="px-2 text-apagado hover:text-rojo"
              aria-label="Quitar renglón"
              onClick={() => onCambio(renglones.filter((_, j) => j !== i))}
            >
              ✕
            </button>
            {(() => {
              const p = r.producto_id ? productos.find((x) => x.id === r.producto_id) : undefined;
              if (!p) return null;
              if (precioDe(p, lista) == null)
                return <span className="col-span-2 text-xs text-naranja sm:col-span-4">Este producto no tiene precio cargado: escribilo a mano.</span>;
              if (lista === "especial" && p.precio_especial == null)
                return <span className="col-span-2 text-xs text-naranja sm:col-span-4">Sin precio especial: va el de la lista general.</span>;
              return null;
            })()}
          </div>
        );
      })}
      <div className="flex items-center justify-between">
        <Boton
          variante="fantasma"
          className="px-0"
          onClick={() => onCambio([...renglones, { descripcion: "", cantidad: 1, precio_unitario: 0, unidad: "unidad", producto_id: null }])}
        >
          + Agregar renglón
        </Boton>
        <span className="text-sm text-apagado">
          Subtotal <span className="num ml-1 text-texto">{plata(total)}</span>
        </span>
      </div>
    </div>
  );
}

/* ───────────── Movimiento de caja (cobro, pago, gasto, sueldo) ───────────── */
export interface MovimientoInicial {
  tipo: "ingreso" | "egreso";
  titulo: string;
  monto?: number;
  descripcion?: string;
  contacto_id?: number | null;
  venta_id?: number | null;
  compra_id?: number | null;
  empleado_id?: number | null;
  liquidacion_id?: number | null;
  es_adelanto?: boolean;
  categoria?: string; // nombre de categoría de sistema a preseleccionar
  elegirContacto?: "cliente" | "proveedor";
}

export function FormMovimiento({
  abierto,
  inicial,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  inicial: MovimientoInicial;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [billeteras, setBilleteras] = useState<Billetera[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [f, setF] = useState({
    fecha: hoy(),
    monto: 0,
    billetera_id: 0,
    categoria_id: 0,
    medio: "efectivo",
    descripcion: "",
    contacto_id: null as number | null,
  });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    void (async () => {
      const [b, c] = await Promise.all([traerBilleteras(), traerCategorias()]);
      const bs = b.filter((x) => x.activa);
      const cs = c.filter((x) => x.activa && x.tipo === inicial.tipo);
      setBilleteras(bs);
      setCategorias(cs);
      const catId = inicial.categoria ? await categoriaSistema(inicial.categoria, inicial.tipo) : null;
      setF({
        fecha: hoy(),
        monto: inicial.monto ?? 0,
        billetera_id: bs[0]?.id ?? 0,
        categoria_id: catId ?? 0,
        medio: "efectivo",
        descripcion: inicial.descripcion ?? "",
        contacto_id: inicial.contacto_id ?? null,
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  async function guardar() {
    if (!f.monto || f.monto <= 0) return setError("Poné el monto.");
    if (!f.billetera_id) return setError("Elegí la billetera.");
    setGuardando(true);
    try {
      ok(
        await supabase.from("movimientos").insert({
          fecha: f.fecha,
          tipo: inicial.tipo,
          billetera_id: f.billetera_id,
          monto: f.monto,
          categoria_id: f.categoria_id || null,
          medio: f.medio,
          descripcion: f.descripcion || null,
          contacto_id: f.contacto_id ?? null,
          venta_id: inicial.venta_id ?? null,
          compra_id: inicial.compra_id ?? null,
          empleado_id: inicial.empleado_id ?? null,
          liquidacion_id: inicial.liquidacion_id ?? null,
          es_adelanto: inicial.es_adelanto ?? false,
        }),
      );
      onGuardado();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={inicial.titulo}
      abierto={abierto}
      onCerrar={onCerrar}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={() => void guardar()} disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar"}
          </Boton>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Monto">
          <InputPlata valor={f.monto} onCambio={(n) => setF({ ...f, monto: n })} autoFocus />
        </Campo>
        <Campo etiqueta="Categoría">
          <select className="campo" value={f.categoria_id} onChange={(e) => setF({ ...f, categoria_id: Number(e.target.value) })}>
            <option value={0}>Sin categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta={inicial.tipo === "ingreso" ? "Entra a" : "Sale de"}>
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
        {inicial.elegirContacto && (
          <Campo etiqueta={inicial.elegirContacto === "cliente" ? "Cliente (opcional)" : "Proveedor (opcional)"}>
            <SelectorContacto modo={inicial.elegirContacto} valor={f.contacto_id} onCambio={(id) => setF({ ...f, contacto_id: id })} />
          </Campo>
        )}
        <Campo etiqueta="Detalle">
          <input className="campo" placeholder="Ej. flete, luz, cobro a Juan" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} />
        </Campo>
        <Campo etiqueta="Fecha">
          <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
      </div>
      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
    </Modal>
  );
}

/** Borra un movimiento de caja (y su par si es un pase entre billeteras). */
export async function borrarMovimiento(id: number, transferencia_id: string | null) {
  const q = transferencia_id
    ? supabase.from("movimientos").delete().eq("transferencia_id", transferencia_id)
    : supabase.from("movimientos").delete().eq("id", id);
  ok(await q);
}
