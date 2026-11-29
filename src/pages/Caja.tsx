import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { fecha, hoy, MEDIOS, primerDiaMes } from "../lib/format";
import { traerBilleteras } from "../lib/catalogos";
import type { Billetera, Movimiento } from "../lib/tipos";
import { borrarMovimiento, FormMovimiento, type MovimientoInicial } from "../components/Formularios";
import { Boton, Buscador, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Modal, normalizar, Plata, Tarjeta, Vacio } from "../components/ui";

export function Caja() {
  const { esDueno } = useAuth();
  const [params, setParams] = useSearchParams();
  const [desde, setDesde] = useState(primerDiaMes());
  const [hasta, setHasta] = useState(hoy());
  const [billetera, setBilletera] = useState(0);
  const [buscar, setBuscar] = useState("");
  const [form, setForm] = useState<MovimientoInicial | null>(null);
  const [pase, setPase] = useState(false);

  // Accesos rápidos (barra de abajo del celular e Inicio): /caja?gasto=1, ?ingreso=1, ?pase=1
  useEffect(() => {
    if (params.get("gasto")) setForm({ tipo: "egreso", titulo: "Salió plata", elegirContacto: "proveedor" });
    else if (params.get("ingreso")) setForm({ tipo: "ingreso", titulo: "Entró plata", elegirContacto: "cliente" });
    else if (params.get("pase")) setPase(true);
  }, [params]);
  const limpiar = () => {
    if (params.toString()) setParams({});
  };
  const [err, setErr] = useState<string | null>(null);

  const { data, error, cargando, recargar } = useDatos(async () => {
    const [b, m] = await Promise.all([
      traerBilleteras(),
      supabase
        .from("movimientos")
        .select("*, billeteras(nombre), categorias(nombre), contactos(nombre), empleados(nombre)")
        .gte("fecha", desde)
        .lte("fecha", hasta)
        .order("fecha", { ascending: false })
        .order("id", { ascending: false }),
    ]);
    return { billeteras: b, movs: ok(m) as Movimiento[] };
  }, [desde, hasta]);

  const movs = useMemo(() => {
    const t = normalizar(buscar);
    return (data?.movs ?? []).filter(
      (m) =>
        (!billetera || m.billetera_id === billetera) &&
        (!t ||
          normalizar(
            [m.descripcion, m.categorias?.nombre, m.contactos?.nombre, m.empleados?.nombre].filter(Boolean).join(" "),
          ).includes(t)),
    );
  }, [data, billetera, buscar]);

  const reales = movs.filter((m) => !m.transferencia_id);
  const entro = reales.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto), 0);
  const salio = reales.filter((m) => m.tipo === "egreso").reduce((s, m) => s + Number(m.monto), 0);

  async function borrar(m: Movimiento) {
    const txt = m.transferencia_id ? "este pase entre billeteras (las dos patas)" : "este movimiento";
    if (!confirm(`¿Borrar ${txt}? No se puede deshacer.`)) return;
    try {
      await borrarMovimiento(m.id, m.transferencia_id);
      void recargar();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <Encabezado
        titulo="Caja"
        acciones={
          <>
            <Boton onClick={() => setForm({ tipo: "egreso", titulo: "Nuevo gasto", elegirContacto: "proveedor" })}>+ Gasto</Boton>
            <Boton variante="secundario" onClick={() => setForm({ tipo: "ingreso", titulo: "Nuevo ingreso", elegirContacto: "cliente" })}>
              + Ingreso
            </Boton>
            <Boton variante="secundario" onClick={() => setPase(true)}>
              Pase entre billeteras
            </Boton>
          </>
        }
      />
      <ErrorMsg msg={error ?? err} />

      {data && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {data.billeteras
            .filter((b) => b.activa)
            .map((b) => (
              <button
                type="button"
                key={b.id}
                onClick={() => setBilletera(billetera === b.id ? 0 : b.id)}
                className={`rounded-xl border bg-panel p-4 text-left transition-colors ${billetera === b.id ? "border-naranja" : "border-linea hover:border-perla"}`}
              >
                <div className="text-xs uppercase tracking-wider text-apagado">{b.nombre}</div>
                <div className="mt-1 text-xl font-semibold">
                  <Plata n={b.saldo} />
                </div>
              </button>
            ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Campo etiqueta="Desde">
          <input className="campo" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </Campo>
        <Campo etiqueta="Hasta">
          <input className="campo" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </Campo>
        <Buscador valor={buscar} onCambio={setBuscar} placeholder="Detalle, categoría, contacto…" />
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3 text-sm">
        <div>
          <div className="text-apagado">Entró</div>
          <Plata n={entro} className="text-verde" />
        </div>
        <div>
          <div className="text-apagado">Salió</div>
          <Plata n={salio} className="text-rojo" />
        </div>
        <div>
          <div className="text-apagado">Diferencia</div>
          <Plata n={entro - salio} color />
        </div>
      </div>

      <Tarjeta>
        {cargando && !data ? (
          <Cargando />
        ) : movs.length === 0 ? (
          <Vacio>No hay movimientos en estas fechas.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Detalle</th>
                  <th className="hidden sm:table-cell">Billetera</th>
                  <th className="der">Monto</th>
                  {esDueno && <th></th>}
                </tr>
              </thead>
              <tbody>
                {movs.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap">{fecha(m.fecha)}</td>
                    <td>
                      <div>{m.descripcion || m.categorias?.nombre || (m.transferencia_id ? "Pase entre billeteras" : "—")}</div>
                      <div className="text-xs text-apagado">
                        {[
                          m.categorias?.nombre && m.descripcion ? m.categorias.nombre : null,
                          m.contactos?.nombre,
                          m.empleados?.nombre,
                          m.medio ? MEDIOS[m.medio] : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        <span className="sm:hidden"> · {m.billeteras?.nombre}</span>
                        {m.venta_id && (
                          <Link to={`/ventas/${m.venta_id}`} className="ml-1 text-naranja">
                            ver venta
                          </Link>
                        )}
                        {m.compra_id && (
                          <Link to={`/compras/${m.compra_id}`} className="ml-1 text-naranja">
                            ver compra
                          </Link>
                        )}
                      </div>
                    </td>
                    <td className="hidden text-perla sm:table-cell">{m.billeteras?.nombre}</td>
                    <td className="der">
                      <Plata n={m.tipo === "ingreso" ? m.monto : -m.monto} color />
                    </td>
                    {esDueno && (
                      <td className="der w-8">
                        <button type="button" className="text-apagado hover:text-rojo" onClick={() => void borrar(m)} aria-label="Borrar">
                          ✕
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      {form && (
        <FormMovimiento
          abierto
          inicial={form}
          onCerrar={() => {
            setForm(null);
            limpiar();
          }}
          onGuardado={() => {
            setForm(null);
            limpiar();
            void recargar();
          }}
        />
      )}
      <FormPase
        abierto={pase}
        onCerrar={() => {
          setPase(false);
          limpiar();
        }}
        onGuardado={() => {
          setPase(false);
          limpiar();
          void recargar();
        }}
      />
    </>
  );
}

function FormPase({ abierto, onCerrar, onGuardado }: { abierto: boolean; onCerrar: () => void; onGuardado: () => void }) {
  const [bs, setBs] = useState<Billetera[]>([]);
  const [f, setF] = useState({ fecha: hoy(), desde: 0, hacia: 0, monto: 0, descripcion: "" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    void traerBilleteras().then((b) => {
      const act = b.filter((x) => x.activa);
      setBs(act);
      setF({ fecha: hoy(), desde: act[0]?.id ?? 0, hacia: act[1]?.id ?? 0, monto: 0, descripcion: "" });
    });
  }, [abierto]);

  async function guardar() {
    if (!f.monto) return setError("Poné el monto.");
    if (f.desde === f.hacia) return setError("Elegí dos billeteras distintas.");
    const r = await supabase.rpc("fn_transferir", {
      p_fecha: f.fecha,
      p_desde: f.desde,
      p_hacia: f.hacia,
      p_monto: f.monto,
      p_descripcion: f.descripcion || null,
    });
    if (r.error) return setError(r.error.message);
    onGuardado();
  }

  return (
    <Modal titulo="Pase entre billeteras" abierto={abierto} onCerrar={onCerrar}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Sale de">
          <select className="campo" value={f.desde} onChange={(e) => setF({ ...f, desde: Number(e.target.value) })}>
            {bs.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Entra a">
          <select className="campo" value={f.hacia} onChange={(e) => setF({ ...f, hacia: Number(e.target.value) })}>
            {bs.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Monto">
          <InputPlata valor={f.monto} onCambio={(n) => setF({ ...f, monto: n })} autoFocus />
        </Campo>
        <Campo etiqueta="Fecha">
          <input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
        <Campo etiqueta="Detalle (opcional)" className="sm:col-span-2">
          <input
            className="campo"
            placeholder="Ej. depósito en el banco"
            value={f.descripcion}
            onChange={(e) => setF({ ...f, descripcion: e.target.value })}
          />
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
