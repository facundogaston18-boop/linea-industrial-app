import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { fecha } from "../lib/format";
import type { SaldoCC } from "../lib/tipos";
import { Buscador, Cargando, Dato, Encabezado, ErrorMsg, normalizar, Pestanas, Plata, Tarjeta, Vacio } from "../components/ui";
import { SaldoTexto } from "./Contactos";

type Ver = "deudores" | "acreedores" | "todos";

export function CuentasCorrientes() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [ver, setVer] = useState<Ver>((params.get("ver") as Ver) || "deudores");
  const [buscar, setBuscar] = useState("");

  const { data, error, cargando } = useDatos(
    async () => ok(await supabase.from("v_cc_saldos").select("*").order("nombre")) as SaldoCC[],
  );

  const lista = useMemo(() => {
    const t = normalizar(buscar);
    return (data ?? [])
      .filter((s) => {
        const v = Number(s.saldo);
        if (ver === "deudores" && v < 1) return false;
        if (ver === "acreedores" && v > -1) return false;
        return !t || normalizar(s.nombre).includes(t);
      })
      .sort((a, b) => Math.abs(Number(b.saldo)) - Math.abs(Number(a.saldo)));
  }, [data, ver, buscar]);

  const nosDeben = (data ?? []).filter((s) => s.saldo > 0).reduce((a, s) => a + Number(s.saldo), 0);
  const debemos = (data ?? []).filter((s) => s.saldo < 0).reduce((a, s) => a - Number(s.saldo), 0);

  return (
    <>
      <Encabezado titulo="Cuentas corrientes" sub="Lo que nos deben los clientes y lo que les debemos a los proveedores." />
      <div className="mb-5 grid grid-cols-2 gap-3">
        <Dato etiqueta="Nos deben">
          <Plata n={nosDeben} className="text-verde" />
        </Dato>
        <Dato etiqueta="Debemos">
          <Plata n={debemos} className="text-rojo" />
        </Dato>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pestanas
          valor={ver}
          onCambio={setVer}
          opciones={[
            { valor: "deudores", etiqueta: "Nos deben" },
            { valor: "acreedores", etiqueta: "Les debemos" },
            { valor: "todos", etiqueta: "Todos" },
          ]}
        />
        <Buscador valor={buscar} onCambio={setBuscar} />
      </div>
      <ErrorMsg msg={error} />
      <Tarjeta>
        {cargando && !data ? (
          <Cargando />
        ) : lista.length === 0 ? (
          <Vacio>{ver === "todos" ? "No hay contactos." : "Nadie con saldo pendiente."}</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Contacto</th>
                  <th className="hidden sm:table-cell">Último movimiento</th>
                  <th className="der">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((s) => (
                  <tr key={s.contacto_id} className="clic" onClick={() => nav(`/cuentas-corrientes/${s.contacto_id}`)}>
                    <td>
                      {s.nombre}
                      <div className="text-xs text-apagado">
                        {[s.es_cliente && "Cliente", s.es_proveedor && "Proveedor"].filter(Boolean).join(" y ")}
                      </div>
                    </td>
                    <td className="hidden text-perla sm:table-cell">{fecha(s.ultimo_movimiento) || "—"}</td>
                    <td className="der">
                      <SaldoTexto saldo={Number(s.saldo)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </>
  );
}
