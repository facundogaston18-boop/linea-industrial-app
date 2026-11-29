import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { ESTADOS_VENTA, fecha, hoy, primerDiaMes } from "../lib/format";
import type { Billetera, SaldoCC, Venta } from "../lib/tipos";
import { Boton, Cargando, Dato, Encabezado, ErrorMsg, Insignia, Plata, Tarjeta, Vacio } from "../components/ui";

export function Inicio() {
  const nav = useNavigate();
  const { data, error, cargando } = useDatos(async () => {
    const desde = primerDiaMes();
    const [ventasMes, movsMes, billeteras, saldos, enCurso] = await Promise.all([
      supabase.from("ventas").select("total, estado").gte("fecha", desde).not("estado", "in", "(presupuesto,anulada)"),
      supabase.from("movimientos").select("tipo, monto").gte("fecha", desde).is("transferencia_id", null),
      supabase.from("v_billeteras_saldo").select("*").eq("activa", true).order("orden"),
      supabase.from("v_cc_saldos").select("*").neq("saldo", 0),
      supabase
        .from("v_ventas_saldo")
        .select("*")
        .in("estado", ["confirmada", "en_fabricacion", "lista"])
        .order("fecha_entrega", { ascending: true, nullsFirst: false })
        .limit(12),
    ]);
    const vm = ok(ventasMes) as { total: number }[];
    const mm = ok(movsMes) as { tipo: string; monto: number }[];
    const sal = ok(saldos) as SaldoCC[];
    return {
      vendido: vm.reduce((s, v) => s + Number(v.total), 0),
      cantVentas: vm.length,
      entro: mm.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto), 0),
      salio: mm.filter((m) => m.tipo === "egreso").reduce((s, m) => s + Number(m.monto), 0),
      billeteras: ok(billeteras) as Billetera[],
      aCobrar: sal.filter((s) => s.saldo > 0).reduce((a, s) => a + Number(s.saldo), 0),
      aPagar: sal.filter((s) => s.saldo < 0).reduce((a, s) => a - Number(s.saldo), 0),
      enCurso: ok(enCurso) as Venta[],
    };
  });

  const mes = new Date().toLocaleDateString("es-AR", { month: "long" });

  return (
    <>
      <Encabezado
        titulo="Inicio"
        sub={`Resumen de ${mes}`}
        acciones={
          <>
            <Boton onClick={() => nav("/ventas?nueva=1")}>+ Venta</Boton>
            <Boton variante="secundario" onClick={() => nav("/ventas?nueva=presupuesto")}>
              + Presupuesto
            </Boton>
            <Boton variante="secundario" onClick={() => nav("/caja?ingreso=1")}>
              + Entró plata
            </Boton>
            <Boton variante="secundario" onClick={() => nav("/caja?gasto=1")}>
              + Salió plata
            </Boton>
          </>
        }
      />
      <ErrorMsg msg={error} />
      {cargando && !data ? (
        <Cargando />
      ) : data ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Dato etiqueta={`Vendido en ${mes}`} acento>
              <Plata n={data.vendido} />
              <div className="text-xs font-normal text-apagado">{data.cantVentas} {data.cantVentas === 1 ? "venta" : "ventas"}</div>
            </Dato>
            <Dato etiqueta="Entró a caja">
              <Plata n={data.entro} />
            </Dato>
            <Dato etiqueta="Salió de caja">
              <Plata n={data.salio} />
            </Dato>
            <Dato etiqueta="Resultado de caja">
              <Plata n={data.entro - data.salio} color />
            </Dato>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Tarjeta className="p-4">
              <h2 className="titulo mb-3 text-base">Plata disponible</h2>
              <ul className="flex flex-col gap-2 text-sm">
                {data.billeteras.map((b) => (
                  <li key={b.id} className="flex justify-between">
                    <span className="text-perla">{b.nombre}</span>
                    <Plata n={b.saldo} />
                  </li>
                ))}
                <li className="flex justify-between border-t border-linea pt-2 font-semibold">
                  <span>Total</span>
                  <Plata n={data.billeteras.reduce((s, b) => s + Number(b.saldo ?? 0), 0)} />
                </li>
              </ul>
            </Tarjeta>
            <Link to="/cuentas-corrientes?ver=deudores">
              <Dato etiqueta="Nos deben (clientes)">
                <Plata n={data.aCobrar} className="text-verde" />
              </Dato>
            </Link>
            <Link to="/cuentas-corrientes?ver=acreedores">
              <Dato etiqueta="Debemos (proveedores)">
                <Plata n={data.aPagar} className="text-rojo" />
              </Dato>
            </Link>
          </div>

          <Tarjeta>
            <div className="flex items-center justify-between border-b border-linea px-4 py-3">
              <h2 className="titulo text-base">Pedidos en curso</h2>
              <Link to="/ventas?f=entregar" className="text-sm text-apagado hover:text-naranja">
                Ver ventas
              </Link>
            </div>
            {data.enCurso.length === 0 ? (
              <Vacio>No hay pedidos en curso.</Vacio>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Cliente</th>
                      <th>Estado</th>
                      <th>Entrega</th>
                      <th className="der">Falta cobrar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.enCurso.map((v) => (
                      <tr key={v.id} className="clic" onClick={() => nav(`/ventas/${v.id}`)}>
                        <td className="num text-apagado">{v.numero}</td>
                        <td>{v.contacto_nombre}</td>
                        <td>
                          <Insignia tono={v.estado === "lista" ? "verde" : "naranja"}>{ESTADOS_VENTA[v.estado]}</Insignia>
                        </td>
                        <td className={v.fecha_entrega && v.fecha_entrega < hoy() ? "text-rojo" : ""}>{fecha(v.fecha_entrega) || "—"}</td>
                        <td className="der">
                          <Plata n={v.pendiente} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>
      ) : null}
    </>
  );
}
