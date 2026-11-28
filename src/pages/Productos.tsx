import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import type { Producto } from "../lib/tipos";
import { Boton, Buscador, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Insignia, Modal, normalizar, Pestanas, Plata, Tarjeta, Vacio } from "../components/ui";

const UNIDAD_TXT: Record<string, string> = { unidad: "por unidad", metro_lineal: "por metro lineal", m2: "por m²" };

export function Productos() {
  const { esDueno } = useAuth();
  const [buscar, setBuscar] = useState("");
  const [cat, setCat] = useState("todas");
  const [form, setForm] = useState<{ abierto: boolean; p?: Producto }>({ abierto: false });
  const [aumento, setAumento] = useState(false);

  const { data, error, cargando, recargar } = useDatos(
    async () => ok(await supabase.from("productos").select("*").order("orden").order("nombre")) as Producto[],
  );

  const categorias = useMemo(() => [...new Set((data ?? []).map((p) => p.categoria))], [data]);
  const lista = useMemo(() => {
    const t = normalizar(buscar);
    return (data ?? []).filter((p) => (cat === "todas" || p.categoria === cat) && (!t || normalizar(p.nombre).includes(t)));
  }, [data, buscar, cat]);
  const sinPrecio = (data ?? []).filter((p) => p.activo && p.precio == null).length;

  return (
    <>
      <Encabezado
        titulo="Productos"
        sub={sinPrecio > 0 ? `${sinPrecio} sin precio cargado` : "Lista de precios para cargar ventas"}
        acciones={
          <>
            <Boton onClick={() => setForm({ abierto: true })}>+ Producto</Boton>
            <Boton variante="secundario" onClick={() => setAumento(true)}>
              Aumentar precios
            </Boton>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pestanas
          valor={cat}
          onCambio={setCat}
          opciones={[{ valor: "todas", etiqueta: "Todos" }, ...categorias.map((c) => ({ valor: c, etiqueta: c }))]}
        />
        <Buscador valor={buscar} onCambio={setBuscar} />
      </div>
      <ErrorMsg msg={error} />
      <Tarjeta>
        {cargando && !data ? (
          <Cargando />
        ) : lista.length === 0 ? (
          <Vacio>No hay productos.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="hidden sm:table-cell">Categoría</th>
                  <th className="der">Precio</th>
                  <th className="der hidden sm:table-cell">Precio Plegarte</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id} className="clic" onClick={() => setForm({ abierto: true, p })}>
                    <td className={p.activo ? "" : "text-apagado line-through"}>
                      {p.nombre}
                      {p.notas && <div className="text-xs text-apagado">{p.notas}</div>}
                    </td>
                    <td className="hidden text-perla sm:table-cell">{p.categoria}</td>
                    <td className="der">
                      {p.precio == null ? <Insignia tono="naranja">Sin precio</Insignia> : <Plata n={p.precio} />}
                      <div className="text-xs text-apagado">{UNIDAD_TXT[p.unidad]}</div>
                    </td>
                    <td className="der hidden sm:table-cell">{p.precio_especial == null ? <span className="text-apagado">—</span> : <Plata n={p.precio_especial} />}</td>
                    <td className="der text-sm text-apagado">Editar</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <FormProducto
        abierto={form.abierto}
        producto={form.p}
        categorias={categorias}
        puedeBorrar={esDueno}
        onCerrar={() => setForm({ abierto: false })}
        onGuardado={() => {
          setForm({ abierto: false });
          void recargar();
        }}
      />
      <FormAumento
        abierto={aumento}
        categorias={categorias}
        onCerrar={() => setAumento(false)}
        onGuardado={() => {
          setAumento(false);
          void recargar();
        }}
      />
    </>
  );
}

function FormProducto({
  abierto,
  producto,
  categorias,
  puedeBorrar,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  producto?: Producto;
  categorias: string[];
  puedeBorrar: boolean;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [f, setF] = useState<Partial<Producto>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) {
      setF(producto ?? { categoria: categorias[0] ?? "Hogar", unidad: "unidad", precio: null, activo: true, orden: 999 });
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, producto]);

  async function guardar() {
    if (!f.nombre?.trim()) return setError("Poné el nombre.");
    const datos = {
      nombre: f.nombre.trim(),
      categoria: f.categoria?.trim() || "Hogar",
      unidad: f.unidad,
      precio: f.precio || null,
      precio_especial: f.precio_especial || null,
      notas: f.notas || null,
      activo: f.activo ?? true,
    };
    const r = f.id ? await supabase.from("productos").update(datos).eq("id", f.id) : await supabase.from("productos").insert({ ...datos, orden: 999 });
    if (r.error) return setError(r.error.message.includes("duplicate") ? "Ya existe un producto con ese nombre." : r.error.message);
    onGuardado();
  }

  async function borrar() {
    if (!f.id || !confirm(`¿Borrar "${f.nombre}"? Las ventas viejas lo siguen mostrando.`)) return;
    const r = await supabase.from("productos").delete().eq("id", f.id);
    if (r.error) return setError(r.error.message);
    onGuardado();
  }

  return (
    <Modal titulo={f.id ? "Editar producto" : "Nuevo producto"} abierto={abierto} onCerrar={onCerrar}>
      <datalist id="categorias-productos">
        {categorias.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" className="sm:col-span-2">
          <input className="campo" autoFocus value={f.nombre ?? ""} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        </Campo>
        <Campo etiqueta="Se vende">
          <select className="campo" value={f.unidad} onChange={(e) => setF({ ...f, unidad: e.target.value as Producto["unidad"] })}>
            <option value="unidad">Por unidad</option>
            <option value="metro_lineal">Por metro lineal</option>
            <option value="m2">Por m²</option>
          </select>
        </Campo>
        <Campo etiqueta={f.unidad === "metro_lineal" ? "Precio del metro" : f.unidad === "m2" ? "Precio del m²" : "Precio"} ayuda="Vacío = a confirmar">
          <InputPlata valor={Number(f.precio ?? 0)} onCambio={(n) => setF({ ...f, precio: n || null })} />
        </Campo>
        <Campo etiqueta="Precio especial (Plegarte)" ayuda="Vacío = usa el precio general">
          <InputPlata valor={Number(f.precio_especial ?? 0)} onCambio={(n) => setF({ ...f, precio_especial: n || null })} />
        </Campo>
        <Campo etiqueta="Categoría">
          <input className="campo" list="categorias-productos" value={f.categoria ?? ""} onChange={(e) => setF({ ...f, categoria: e.target.value })} />
        </Campo>
        <Campo etiqueta="Notas (medidas, variante)">
          <input className="campo" value={f.notas ?? ""} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        </Campo>
        {f.id && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.activo ?? true} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo (aparece al cargar ventas)
          </label>
        )}
      </div>
      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
      <div className="mt-4 flex justify-between gap-2">
        <div>
          {f.id && puedeBorrar && (
            <Boton variante="peligro" onClick={() => void borrar()}>
              Borrar
            </Boton>
          )}
        </div>
        <div className="flex gap-2">
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={() => void guardar()}>Guardar</Boton>
        </div>
      </div>
    </Modal>
  );
}

function FormAumento({ abierto, categorias, onCerrar, onGuardado }: { abierto: boolean; categorias: string[]; onCerrar: () => void; onGuardado: () => void }) {
  const [pct, setPct] = useState("");
  const [cat, setCat] = useState("");
  const [lista, setLista] = useState("ambas");
  const [error, setError] = useState<string | null>(null);

  async function aplicar() {
    const n = Number(pct.replace(",", "."));
    if (!n) return setError("Poné el porcentaje.");
    const nomLista = lista === "general" ? " (lista general)" : lista === "especial" ? " (lista Plegarte)" : "";
    if (!confirm(`¿Subir ${n}% los precios de ${cat || "todos los productos"}${nomLista}?`)) return;
    const r = await supabase.rpc("fn_productos_aumentar", { p_porcentaje: n, p_categoria: cat || null, p_lista: lista });
    if (r.error) return setError(r.error.message);
    setPct("");
    onGuardado();
  }

  return (
    <Modal titulo="Aumentar precios" abierto={abierto} onCerrar={onCerrar}>
      <p className="mb-3 text-sm text-apagado">Sube el precio de los productos activos con precio cargado, redondeando a la centena.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Porcentaje (%)" ayuda="Para bajar, poné un número negativo">
          <input className="campo num" inputMode="decimal" placeholder="10" value={pct} onChange={(e) => setPct(e.target.value)} />
        </Campo>
        <Campo etiqueta="Productos">
          <select className="campo" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Todos</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                Solo {c}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Lista" className="sm:col-span-2">
          <select className="campo" value={lista} onChange={(e) => setLista(e.target.value)}>
            <option value="ambas">Las dos listas</option>
            <option value="general">Solo la lista general</option>
            <option value="especial">Solo la lista Plegarte</option>
          </select>
        </Campo>
      </div>
      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Boton variante="secundario" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton onClick={() => void aplicar()}>Aplicar</Boton>
      </div>
    </Modal>
  );
}
