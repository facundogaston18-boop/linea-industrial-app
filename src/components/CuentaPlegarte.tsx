import { useState } from "react";
import { supabase } from "../lib/supabase";
import { useDatos } from "../lib/useDatos";
import { fecha } from "../lib/format";
import { SaldoTexto } from "../pages/Contactos";
import { Boton, Cargando, ErrorMsg, Plata, Tarjeta, Vacio } from "./ui";

interface MovPlegarte {
  fecha: string;
  concepto: string | null;
  debe: number;
  haber: number;
}
interface RespPlegarte {
  saldo: number;
  actualizado: string;
  movimientos: MovPlegarte[];
}

/**
 * Cuenta de Línea Industrial tal como la lleva la app de Plegarte (solo lectura).
 * En Plegarte, Debe = lo que nos compraron (órdenes de compra) y Haber = lo que nos pagaron o prestaron.
 * Saldo positivo: Plegarte nos debe; negativo: le debemos a Plegarte.
 */
export function CuentaPlegarte({ saldoAca }: { saldoAca: number }) {
  const [todos, setTodos] = useState(false);
  const { data, error, cargando, recargar } = useDatos(async () => {
    const r = await supabase.rpc("fn_cc_plegarte");
    if (r.error) throw new Error(r.error.message);
    return r.data as RespPlegarte;
  });

  let acum = 0;
  const movs = (data?.movimientos ?? []).map((m) => ({ ...m, saldo: (acum += Number(m.debe) - Number(m.haber)) })).reverse();
  const visibles = todos ? movs : movs.slice(0, 15);
  const dif = data ? Number(data.saldo) - saldoAca : 0;

  return (
    <Tarjeta className="lg:col-span-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea px-4 py-3">
        <div>
          <h2 className="titulo text-base">Cuenta según la app de Plegarte</h2>
          <p className="text-xs text-apagado">Solo para ver. Se carga en la app de Plegarte.</p>
        </div>
        <Boton variante="secundario" onClick={() => void recargar()} disabled={cargando}>
          Actualizar
        </Boton>
      </div>
      {cargando && !data ? (
        <Cargando />
      ) : error ? (
        <div className="p-4">
          <ErrorMsg msg={`No se pudo leer la cuenta de Plegarte: ${error}`} />
        </div>
      ) : !data ? null : (
        <>
          <div className="grid gap-3 border-b border-linea p-4 text-sm sm:grid-cols-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-apagado">Saldo en Plegarte</div>
              <div className="mt-1 text-xl font-semibold">
                <SaldoTexto saldo={Number(data.saldo)} />
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-apagado">Saldo en esta app</div>
              <div className="mt-1 text-xl font-semibold">
                <SaldoTexto saldo={saldoAca} />
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-apagado">Diferencia</div>
              <div className={`mt-1 text-xl font-semibold ${Math.abs(dif) < 1 ? "text-verde" : "text-naranja"}`}>
                {Math.abs(dif) < 1 ? "Coinciden" : <Plata n={Math.abs(dif)} />}
              </div>
            </div>
          </div>
          {movs.length === 0 ? (
            <Vacio>Sin movimientos en Plegarte.</Vacio>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Concepto</th>
                    <th className="der">Nos compró</th>
                    <th className="der">Nos pagó / prestó</th>
                    <th className="der">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((m, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap">{fecha(m.fecha)}</td>
                      <td>{m.concepto}</td>
                      <td className="der">{Number(m.debe) > 0 ? <Plata n={m.debe} /> : ""}</td>
                      <td className="der">{Number(m.haber) > 0 ? <Plata n={m.haber} /> : ""}</td>
                      <td className="der">
                        <Plata n={m.saldo} color />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linea px-4 py-3 text-xs text-apagado">
            <span>
              {movs.length} movimientos · leído {new Date(data.actualizado).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}. Saldo verde:
              Plegarte nos debe; rojo: le debemos.
            </span>
            {movs.length > 15 && (
              <button type="button" className="text-naranja" onClick={() => setTodos(!todos)}>
                {todos ? "Ver los últimos 15" : `Ver los ${movs.length}`}
              </button>
            )}
          </div>
        </>
      )}
    </Tarjeta>
  );
}
