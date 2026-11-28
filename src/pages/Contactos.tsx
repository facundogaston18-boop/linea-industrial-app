import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import type { Contacto, SaldoCC } from "../lib/tipos";
import { FormContacto } from "../components/Formularios";
import { Boton, Buscador, Cargando, Encabezado, ErrorMsg, Insignia, normalizar, Plata, Tarjeta, Vacio } from "../components/ui";

/** Clientes o proveedores: la misma tabla de contactos, filtrada. */
export function Contactos({ modo }: { modo: "cliente" | "proveedor" }) {
  const nav = useNavigate();
  const [buscar, setBuscar] = useState("");
  const [inactivos, setInactivos] = useState(false);
  const [form, setForm] = useState<{ abierto: boolean; c?: Contacto }>({ abierto: false });

  const { data, error, cargando, recargar } = useDatos(async () => {
    const campo = modo === "cliente" ? "es_cliente" : "es_proveedor";
    const [c, s] = await Promise.all([
      supabase.from("contactos").select("*").eq(campo, true).order("nombre"),
      supabase.from("v_cc_saldos").select("contacto_id, saldo").eq(campo, true),
    ]);
    const saldos = new Map((ok(s) as SaldoCC[]).map((x) => [x.contacto_id, Number(x.saldo)]));
    return (ok(c) as Contacto[]).map((x) => ({ ...x, saldo: saldos.get(x.id) ?? 0 }));
  }, [modo]);

  const lista = useMemo(() => {
    const t = normalizar(buscar);
    return (data ?? []).filter(
      (c) =>
        (inactivos || c.activo) &&
        (!t || normalizar(c.nombre).includes(t) || (c.telefono ?? "").includes(t) || normalizar(c.rubro ?? "").includes(t)),
    );
  }, [data, buscar, inactivos]);

  const titulo = modo === "cliente" ? "Clientes" : "Proveedores";

  return (
    <>
      <Encabezado
        titulo={titulo}
        sub={data ? `${data.filter((c) => c.activo).length} activos` : undefined}
        acciones={<Boton onClick={() => setForm({ abierto: true })}>+ Nuevo {modo}</Boton>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <Buscador valor={buscar} onCambio={setBuscar} placeholder={modo === "cliente" ? "Nombre o teléfono…" : "Nombre, rubro…"} />
        <label className="flex items-center gap-2 text-sm text-apagado">
          <input type="checkbox" checked={inactivos} onChange={(e) => setInactivos(e.target.checked)} /> Ver inactivos
        </label>
      </div>
      <ErrorMsg msg={error} />
      <Tarjeta>
        {cargando && !data ? (
          <Cargando />
        ) : lista.length === 0 ? (
          <Vacio>No hay {titulo.toLowerCase()} cargados.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Teléfono</th>
                  <th className="hidden sm:table-cell">{modo === "cliente" ? "Localidad" : "Rubro"}</th>
                  <th className="der">Saldo</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id} className="clic" onClick={() => nav(`/cuentas-corrientes/${c.id}`)}>
                    <td>
                      {c.nombre}
                      <div className="mt-0.5 flex gap-1">
                        {c.es_cliente && c.es_proveedor && <Insignia>Cliente y proveedor</Insignia>}
                        {!c.activo && <Insignia tono="rojo">Inactivo</Insignia>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-perla">{c.telefono}</td>
                    <td className="hidden text-perla sm:table-cell">{modo === "cliente" ? c.localidad : c.rubro}</td>
                    <td className="der">
                      <SaldoTexto saldo={c.saldo} />
                    </td>
                    <td className="der">
                      <button
                        type="button"
                        className="text-sm text-apagado hover:text-naranja"
                        onClick={(e) => {
                          e.stopPropagation();
                          setForm({ abierto: true, c });
                        }}
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <FormContacto
        abierto={form.abierto}
        modo={modo}
        inicial={form.c}
        onCerrar={() => setForm({ abierto: false })}
        onGuardado={() => {
          setForm({ abierto: false });
          void recargar();
        }}
      />
    </>
  );
}

export function SaldoTexto({ saldo }: { saldo: number }) {
  if (Math.abs(saldo) < 1) return <span className="text-xs text-apagado">Al día</span>;
  return (
    <span className="flex flex-col items-end">
      <Plata n={Math.abs(saldo)} className={saldo > 0 ? "text-verde" : "text-rojo"} />
      <span className="text-xs text-apagado">{saldo > 0 ? "nos debe" : "le debemos"}</span>
    </span>
  );
}
