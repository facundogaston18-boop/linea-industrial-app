import { useState } from "react";
import { supabase } from "../lib/supabase";
import { ok, useDatos } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { fecha } from "../lib/format";
import { traerBilleteras, traerCategorias } from "../lib/catalogos";
import { Boton, Campo, Cargando, Encabezado, ErrorMsg, Insignia, Plata, Tarjeta } from "../components/ui";

interface UsuarioLista {
  user_id: string;
  email: string;
  nombre: string;
  rol: string;
  activo: boolean;
}
interface Pendiente {
  user_id: string;
  email: string;
  creado: string;
}

export function Ajustes() {
  const { esDueno } = useAuth();
  return (
    <>
      <Encabezado titulo="Ajustes" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Billeteras />
        <Categorias />
        {esDueno && <Usuarios />}
        <MiClave />
      </div>
    </>
  );
}

function Billeteras() {
  const { data, error, recargar } = useDatos(traerBilleteras);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState("banco");
  const [err, setErr] = useState<string | null>(null);

  async function agregar() {
    if (!nombre.trim()) return;
    const r = await supabase.from("billeteras").insert({ nombre: nombre.trim(), tipo, orden: (data?.length ?? 0) + 1 });
    if (r.error) return setErr(r.error.message);
    setNombre("");
    void recargar();
  }
  async function alternar(id: number, activa: boolean) {
    await supabase.from("billeteras").update({ activa: !activa }).eq("id", id);
    void recargar();
  }

  return (
    <Tarjeta className="p-4">
      <h2 className="titulo mb-1 text-base">Billeteras</h2>
      <p className="mb-3 text-sm text-apagado">Dónde está la plata: efectivo, cada banco, Mercado Pago.</p>
      <ErrorMsg msg={error ?? err} />
      <ul className="mb-3 flex flex-col divide-y divide-linea text-sm">
        {(data ?? []).map((b) => (
          <li key={b.id} className="flex items-center justify-between py-2">
            <span className={b.activa ? "" : "text-apagado line-through"}>{b.nombre}</span>
            <span className="flex items-center gap-3">
              <Plata n={b.saldo} />
              <button type="button" className="text-xs text-apagado hover:text-naranja" onClick={() => void alternar(b.id, b.activa)}>
                {b.activa ? "Ocultar" : "Activar"}
              </button>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className="campo" placeholder="Nueva billetera (ej. Banco Provincia)" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <select className="campo w-36" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="efectivo">Efectivo</option>
          <option value="banco">Banco</option>
          <option value="billetera_virtual">Virtual</option>
          <option value="otro">Otro</option>
        </select>
        <Boton onClick={() => void agregar()}>Agregar</Boton>
      </div>
    </Tarjeta>
  );
}

function Categorias() {
  const { data, error, recargar } = useDatos(traerCategorias);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<"egreso" | "ingreso">("egreso");
  const [err, setErr] = useState<string | null>(null);

  async function agregar() {
    if (!nombre.trim()) return;
    const r = await supabase.from("categorias").insert({ nombre: nombre.trim(), tipo });
    if (r.error) return setErr(r.error.message.includes("duplicate") ? "Ya existe." : r.error.message);
    setNombre("");
    void recargar();
  }
  async function alternar(id: number, activa: boolean) {
    await supabase.from("categorias").update({ activa: !activa }).eq("id", id);
    void recargar();
  }

  return (
    <Tarjeta className="p-4">
      <h2 className="titulo mb-1 text-base">Categorías de caja</h2>
      <p className="mb-3 text-sm text-apagado">Para saber en qué se va la plata.</p>
      <ErrorMsg msg={error ?? err} />
      {(["egreso", "ingreso"] as const).map((t) => (
        <div key={t} className="mb-3">
          <div className="mb-1 text-xs uppercase tracking-wider text-apagado">{t === "egreso" ? "Gastos" : "Ingresos"}</div>
          <div className="flex flex-wrap gap-1.5">
            {(data ?? [])
              .filter((c) => c.tipo === t)
              .map((c) => (
                <button
                  type="button"
                  key={c.id}
                  disabled={c.sistema}
                  title={c.sistema ? "La usa la app, no se puede ocultar" : c.activa ? "Tocá para ocultar" : "Tocá para activar"}
                  onClick={() => void alternar(c.id, c.activa)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${c.activa ? "border-linea text-perla" : "border-linea/50 text-apagado line-through"} ${c.sistema ? "cursor-default" : "hover:border-naranja"}`}
                >
                  {c.nombre}
                </button>
              ))}
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <input className="campo" placeholder="Nueva categoría" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <select className="campo w-32" value={tipo} onChange={(e) => setTipo(e.target.value as "egreso" | "ingreso")}>
          <option value="egreso">Gasto</option>
          <option value="ingreso">Ingreso</option>
        </select>
        <Boton onClick={() => void agregar()}>Agregar</Boton>
      </div>
    </Tarjeta>
  );
}

function Usuarios() {
  const { data, error, cargando, recargar } = useDatos(async () => {
    const [u, p] = await Promise.all([supabase.rpc("fn_usuarios_lista"), supabase.rpc("fn_usuarios_pendientes")]);
    return { usuarios: ok(u) as UsuarioLista[], pendientes: ok(p) as Pendiente[] };
  });
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);

  async function habilitar(p: Pendiente, rol: string) {
    const nombre = (nombres[p.user_id] ?? "").trim() || p.email.split("@")[0];
    const r = await supabase.from("usuarios").insert({ user_id: p.user_id, nombre, rol });
    if (r.error) return setErr(r.error.message);
    void recargar();
  }
  async function cambiar(u: UsuarioLista, cambios: Partial<UsuarioLista>) {
    const r = await supabase.from("usuarios").update(cambios).eq("user_id", u.user_id);
    if (r.error) return setErr(r.error.message);
    void recargar();
  }

  return (
    <Tarjeta className="p-4 lg:col-span-2">
      <h2 className="titulo mb-1 text-base">Usuarios</h2>
      <p className="mb-3 text-sm text-apagado">
        Para sumar a alguien: que entre a la app, toque "Crear cuenta" con su mail, y después lo habilitás acá. El dueño puede borrar registros; el
        operador carga y edita.
      </p>
      <ErrorMsg msg={error ?? err} />
      {cargando && !data ? (
        <Cargando />
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-linea text-sm">
            {data?.usuarios.map((u) => (
              <li key={u.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className={u.activo ? "" : "text-apagado line-through"}>{u.nombre}</span>
                  <span className="ml-2 text-xs text-apagado">{u.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <select className="campo w-32 min-h-0 py-1" value={u.rol} onChange={(e) => void cambiar(u, { rol: e.target.value })}>
                    <option value="dueno">Dueño</option>
                    <option value="operador">Operador</option>
                  </select>
                  <button type="button" className="text-xs text-apagado hover:text-naranja" onClick={() => void cambiar(u, { activo: !u.activo })}>
                    {u.activo ? "Desactivar" : "Activar"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {data && data.pendientes.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 flex items-center gap-2 text-sm">
                <Insignia tono="naranja">Esperando acceso</Insignia>
              </div>
              <ul className="flex flex-col gap-2 text-sm">
                {data.pendientes.map((p) => (
                  <li key={p.user_id} className="flex flex-wrap items-center gap-2 rounded-md border border-linea p-2">
                    <span className="min-w-40 flex-1">
                      {p.email} <span className="text-xs text-apagado">({fecha(p.creado)})</span>
                    </span>
                    <input
                      className="campo w-40 min-h-0 py-1"
                      placeholder="Nombre"
                      value={nombres[p.user_id] ?? ""}
                      onChange={(e) => setNombres({ ...nombres, [p.user_id]: e.target.value })}
                    />
                    <Boton className="min-h-0 py-1.5" onClick={() => void habilitar(p, "operador")}>
                      Habilitar
                    </Boton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Tarjeta>
  );
}

function MiClave() {
  const [clave, setClave] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function cambiar() {
    setMsg(null);
    setErr(null);
    if (clave.length < 8) return setErr("Usá al menos 8 caracteres.");
    const { error } = await supabase.auth.updateUser({ password: clave });
    if (error) return setErr(error.message);
    setClave("");
    setMsg("Listo, contraseña cambiada.");
  }

  return (
    <Tarjeta className="p-4">
      <h2 className="titulo mb-3 text-base">Mi contraseña</h2>
      <Campo etiqueta="Contraseña nueva">
        <input className="campo" type="password" autoComplete="new-password" value={clave} onChange={(e) => setClave(e.target.value)} />
      </Campo>
      <div className="mt-3">
        <ErrorMsg msg={err} />
        {msg && <div className="text-sm text-verde">{msg}</div>}
      </div>
      <Boton className="mt-3" onClick={() => void cambiar()}>
        Cambiar
      </Boton>
    </Tarjeta>
  );
}
