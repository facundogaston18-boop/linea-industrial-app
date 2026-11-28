import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { fecha, hoy, MODALIDADES, plata } from "../lib/format";
import { traerEmpleados } from "../lib/catalogos";
import type { Empleado, Liquidacion } from "../lib/tipos";
import { FormMovimiento, type MovimientoInicial } from "../components/Formularios";
import { Boton, Campo, Cargando, Encabezado, ErrorMsg, InputPlata, Insignia, Modal, Plata, Tarjeta, Vacio } from "../components/ui";

export function Sueldos() {
  const { esDueno } = useAuth();
  const [verInactivos, setVerInactivos] = useState(false);
  const [formEmp, setFormEmp] = useState<{ abierto: boolean; e?: Empleado }>({ abierto: false });
  const [liquidar, setLiquidar] = useState<Empleado | null>(null);
  const [mov, setMov] = useState<MovimientoInicial | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, cargando, recargar } = useDatos(async () => {
    const [e, l] = await Promise.all([
      traerEmpleados(),
      supabase.from("v_liquidaciones_saldo").select("*").order("hasta", { ascending: false }).order("id", { ascending: false }).limit(60),
    ]);
    return { empleados: e, liquidaciones: ok(l) as Liquidacion[] };
  });

  const empleados = (data?.empleados ?? []).filter((e) => verInactivos || e.activo);
  const aPagar = (data?.liquidaciones ?? []).reduce((s, l) => s + Math.max(Number(l.pendiente), 0), 0);

  async function borrarLiq(l: Liquidacion) {
    if (Number(l.pagado) > 0) return setErr("Esa liquidación tiene pagos. Borrá primero los pagos desde Caja.");
    if (!confirm(`¿Borrar la liquidación de ${l.empleado_nombre}?`)) return;
    const r = await supabase.from("liquidaciones").delete().eq("id", l.id);
    if (r.error) setErr(r.error.message);
    void recargar();
  }

  return (
    <>
      <Encabezado
        titulo="Sueldos"
        sub={aPagar > 0 ? `Falta pagar ${plata(aPagar)} de liquidaciones` : undefined}
        acciones={<Boton onClick={() => setFormEmp({ abierto: true })}>+ Empleado</Boton>}
      />
      <ErrorMsg msg={error ?? err} />
      {cargando && !data ? (
        <Cargando />
      ) : (
        <div className="flex flex-col gap-6">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="titulo text-base">Empleados</h2>
              <label className="flex items-center gap-2 text-sm text-apagado">
                <input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} /> Ver inactivos
              </label>
            </div>
            {empleados.length === 0 ? (
              <Tarjeta>
                <Vacio>Todavía no hay empleados cargados.</Vacio>
              </Tarjeta>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {empleados.map((e) => (
                  <Tarjeta key={e.id} className="flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">{e.nombre}</div>
                        <div className="text-xs text-apagado">
                          {[e.puesto, MODALIDADES[e.modalidad]].filter(Boolean).join(" · ")}
                          {" · "}
                          {plata(e.monto_base)}
                          {e.modalidad === "por_dia" ? " por día" : ""}
                        </div>
                      </div>
                      <button type="button" className="text-xs text-apagado hover:text-naranja" onClick={() => setFormEmp({ abierto: true, e })}>
                        Editar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <div className="text-xs text-apagado">Adelantos sin descontar</div>
                        <Plata n={e.adelantos_pendientes} className={Number(e.adelantos_pendientes) > 0 ? "text-naranja" : ""} />
                      </div>
                      <div>
                        <div className="text-xs text-apagado">Última liquidación</div>
                        {fecha(e.ultima_liquidacion) || "—"}
                      </div>
                    </div>
                    {!e.activo && <Insignia tono="rojo">Inactivo</Insignia>}
                    {e.activo && (
                      <div className="flex gap-2">
                        <Boton className="flex-1" onClick={() => setLiquidar(e)}>
                          Liquidar
                        </Boton>
                        <Boton
                          variante="secundario"
                          className="flex-1"
                          onClick={() =>
                            setMov({
                              tipo: "egreso",
                              titulo: `Adelanto a ${e.nombre}`,
                              empleado_id: e.id,
                              es_adelanto: true,
                              categoria: "Adelantos de sueldo",
                              descripcion: `Adelanto ${e.nombre}`,
                            })
                          }
                        >
                          Adelanto
                        </Boton>
                      </div>
                    )}
                  </Tarjeta>
                ))}
              </div>
            )}
          </div>

          <Tarjeta>
            <div className="border-b border-linea px-4 py-3">
              <h2 className="titulo text-base">Liquidaciones</h2>
            </div>
            {(data?.liquidaciones ?? []).length === 0 ? (
              <Vacio>Sin liquidaciones todavía.</Vacio>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Período</th>
                      <th>Empleado</th>
                      <th className="der">Neto</th>
                      <th className="der">Falta pagar</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.liquidaciones.map((l) => (
                      <tr key={l.id}>
                        <td className="whitespace-nowrap">
                          {fecha(l.desde)} al {fecha(l.hasta)}
                        </td>
                        <td>
                          {l.empleado_nombre}
                          <div className="text-xs text-apagado">
                            Básico {plata(l.basico)}
                            {Number(l.extras) > 0 && ` + extras ${plata(l.extras)}`}
                            {Number(l.descuentos) > 0 && ` − desc. ${plata(l.descuentos)}`}
                            {Number(l.adelantos) > 0 && ` − adelantos ${plata(l.adelantos)}`}
                          </div>
                        </td>
                        <td className="der">
                          <Plata n={l.neto} />
                        </td>
                        <td className="der">
                          {Number(l.pendiente) > 0 ? <Plata n={l.pendiente} className="text-naranja" /> : <span className="text-xs text-verde">Pagada</span>}
                        </td>
                        <td className="der whitespace-nowrap">
                          {Number(l.pendiente) > 0 && (
                            <button
                              type="button"
                              className="text-sm text-naranja"
                              onClick={() =>
                                setMov({
                                  tipo: "egreso",
                                  titulo: `Pagar sueldo a ${l.empleado_nombre}`,
                                  monto: Number(l.pendiente),
                                  empleado_id: l.empleado_id,
                                  liquidacion_id: l.id,
                                  categoria: "Sueldos",
                                  descripcion: `Sueldo ${l.empleado_nombre} ${fecha(l.desde)} al ${fecha(l.hasta)}`,
                                })
                              }
                            >
                              Pagar
                            </button>
                          )}
                          {esDueno && (
                            <button type="button" className="ml-3 text-apagado hover:text-rojo" onClick={() => void borrarLiq(l)} aria-label="Borrar">
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>
      )}

      <FormEmpleado
        abierto={formEmp.abierto}
        empleado={formEmp.e}
        onCerrar={() => setFormEmp({ abierto: false })}
        onGuardado={() => {
          setFormEmp({ abierto: false });
          void recargar();
        }}
      />
      {liquidar && (
        <FormLiquidacion
          empleado={liquidar}
          onCerrar={() => setLiquidar(null)}
          onGuardado={() => {
            setLiquidar(null);
            void recargar();
          }}
        />
      )}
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
    </>
  );
}

function FormEmpleado({
  abierto,
  empleado,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  empleado?: Empleado;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [f, setF] = useState<Partial<Empleado>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) {
      setF(empleado ?? { modalidad: "quincenal", monto_base: 0, activo: true });
      setError(null);
    }
  }, [abierto, empleado]);

  async function guardar() {
    if (!f.nombre?.trim()) return setError("Poné el nombre.");
    const datos = {
      nombre: f.nombre.trim(),
      puesto: f.puesto || null,
      telefono: f.telefono || null,
      cuil: f.cuil || null,
      modalidad: f.modalidad,
      monto_base: f.monto_base ?? 0,
      fecha_ingreso: f.fecha_ingreso || null,
      activo: f.activo ?? true,
      notas: f.notas || null,
    };
    const r = f.id ? await supabase.from("empleados").update(datos).eq("id", f.id) : await supabase.from("empleados").insert(datos);
    if (r.error) return setError(r.error.message);
    onGuardado();
  }

  return (
    <Modal titulo={f.id ? "Editar empleado" : "Nuevo empleado"} abierto={abierto} onCerrar={onCerrar}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" className="sm:col-span-2">
          <input className="campo" autoFocus value={f.nombre ?? ""} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        </Campo>
        <Campo etiqueta="Puesto">
          <input className="campo" placeholder="Carpintero, soldador…" value={f.puesto ?? ""} onChange={(e) => setF({ ...f, puesto: e.target.value })} />
        </Campo>
        <Campo etiqueta="Teléfono">
          <input className="campo" value={f.telefono ?? ""} onChange={(e) => setF({ ...f, telefono: e.target.value })} />
        </Campo>
        <Campo etiqueta="Cómo cobra">
          <select className="campo" value={f.modalidad} onChange={(e) => setF({ ...f, modalidad: e.target.value })}>
            {Object.entries(MODALIDADES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta={f.modalidad === "por_dia" ? "Valor del día" : "Sueldo del período"}>
          <InputPlata valor={Number(f.monto_base ?? 0)} onCambio={(n) => setF({ ...f, monto_base: n })} />
        </Campo>
        <Campo etiqueta="CUIL">
          <input className="campo" value={f.cuil ?? ""} onChange={(e) => setF({ ...f, cuil: e.target.value })} />
        </Campo>
        <Campo etiqueta="Fecha de ingreso">
          <input className="campo" type="date" value={f.fecha_ingreso ?? ""} onChange={(e) => setF({ ...f, fecha_ingreso: e.target.value })} />
        </Campo>
        <Campo etiqueta="Notas" className="sm:col-span-2">
          <textarea className="campo" rows={2} value={f.notas ?? ""} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        </Campo>
        {f.id && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.activo ?? true} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo
          </label>
        )}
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

function sumarDias(d: string, n: number) {
  const x = new Date(d + "T12:00:00");
  x.setDate(x.getDate() + n);
  return x.toISOString().slice(0, 10);
}

function periodoSugerido(e: Empleado): { desde: string; hasta: string } {
  if (e.ultima_liquidacion) {
    const desde = sumarDias(e.ultima_liquidacion, 1);
    const largo = e.modalidad === "semanal" ? 6 : e.modalidad === "quincenal" ? 14 : e.modalidad === "mensual" ? 29 : 6;
    return { desde, hasta: sumarDias(desde, largo) };
  }
  const h = hoy();
  const dia = Number(h.slice(8, 10));
  if (e.modalidad === "quincenal") {
    const ini = dia <= 15 ? h.slice(0, 8) + "01" : h.slice(0, 8) + "16";
    const fin = dia <= 15 ? h.slice(0, 8) + "15" : sumarDias(sumarDias(h.slice(0, 8) + "28", 4).slice(0, 8) + "01", -1);
    return { desde: ini, hasta: fin };
  }
  if (e.modalidad === "mensual") {
    return { desde: h.slice(0, 8) + "01", hasta: sumarDias(sumarDias(h.slice(0, 8) + "28", 4).slice(0, 8) + "01", -1) };
  }
  return { desde: sumarDias(h, -6), hasta: h };
}

function FormLiquidacion({ empleado: e, onCerrar, onGuardado }: { empleado: Empleado; onCerrar: () => void; onGuardado: () => void }) {
  const p = periodoSugerido(e);
  const porDia = e.modalidad === "por_dia";
  const [f, setF] = useState({
    desde: p.desde,
    hasta: p.hasta,
    dias: porDia ? 6 : 0,
    basico: porDia ? Number(e.monto_base) * 6 : Number(e.monto_base),
    extras: 0,
    descuentos: 0,
    adelantos: Math.max(Number(e.adelantos_pendientes ?? 0), 0),
    notas: "",
  });
  const [error, setError] = useState<string | null>(null);
  const neto = f.basico + f.extras - f.descuentos - f.adelantos;

  async function guardar() {
    if (f.hasta < f.desde) return setError("La fecha 'hasta' es anterior a 'desde'.");
    try {
      ok(
        await supabase.from("liquidaciones").insert({
          empleado_id: e.id,
          desde: f.desde,
          hasta: f.hasta,
          dias: porDia ? f.dias : null,
          basico: f.basico,
          extras: f.extras,
          descuentos: f.descuentos,
          adelantos: f.adelantos,
          notas: f.notas || null,
        }),
      );
      onGuardado();
    } catch (er) {
      setError(er instanceof Error ? er.message : String(er));
    }
  }

  return (
    <Modal titulo={`Liquidar a ${e.nombre}`} abierto onCerrar={onCerrar}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Desde">
          <input className="campo" type="date" value={f.desde} onChange={(x) => setF({ ...f, desde: x.target.value })} />
        </Campo>
        <Campo etiqueta="Hasta">
          <input className="campo" type="date" value={f.hasta} onChange={(x) => setF({ ...f, hasta: x.target.value })} />
        </Campo>
        {porDia && (
          <Campo etiqueta={`Días trabajados (${plata(e.monto_base)} c/u)`}>
            <input
              className="campo num text-right"
              inputMode="decimal"
              value={f.dias}
              onChange={(x) => {
                const d = Number(x.target.value.replace(",", ".")) || 0;
                setF({ ...f, dias: d, basico: d * Number(e.monto_base) });
              }}
            />
          </Campo>
        )}
        <Campo etiqueta="Básico">
          <InputPlata valor={f.basico} onCambio={(n) => setF({ ...f, basico: n })} />
        </Campo>
        <Campo etiqueta="Extras / premios">
          <InputPlata valor={f.extras} onCambio={(n) => setF({ ...f, extras: n })} />
        </Campo>
        <Campo etiqueta="Descuentos (faltas, etc.)">
          <InputPlata valor={f.descuentos} onCambio={(n) => setF({ ...f, descuentos: n })} />
        </Campo>
        <Campo etiqueta="Adelantos a descontar" ayuda={`Tiene ${plata(e.adelantos_pendientes)} sin descontar`}>
          <InputPlata valor={f.adelantos} onCambio={(n) => setF({ ...f, adelantos: n })} />
        </Campo>
        <Campo etiqueta="Notas" className="sm:col-span-2">
          <input className="campo" value={f.notas} onChange={(x) => setF({ ...f, notas: x.target.value })} />
        </Campo>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-md bg-panel-2 px-4 py-3">
        <span className="titulo">Neto a pagar</span>
        <span className="num text-xl font-semibold">{plata(neto)}</span>
      </div>
      <div className="mt-4">
        <ErrorMsg msg={error} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Boton variante="secundario" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton onClick={() => void guardar()}>Guardar liquidación</Boton>
      </div>
      <p className="mt-3 text-xs text-apagado">Después de guardar, tocá "Pagar" en la liquidación para registrar la salida de plata.</p>
    </Modal>
  );
}
