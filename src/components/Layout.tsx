import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Logo } from "./Logo";

const MENU = [
  { a: "/", t: "Inicio", fin: true },
  { a: "/ventas", t: "Ventas" },
  { a: "/clientes", t: "Clientes" },
  { a: "/productos", t: "Productos" },
  { a: "/caja", t: "Caja" },
  { a: "/compras", t: "Compras" },
  { a: "/proveedores", t: "Proveedores" },
  { a: "/cuentas-corrientes", t: "Cuentas corrientes" },
  { a: "/sueldos", t: "Sueldos" },
  { a: "/ajustes", t: "Ajustes" },
];

export function Layout() {
  const { usuario, salir } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [cargar, setCargar] = useState(false);
  const loc = useLocation();
  const navegar = useNavigate();
  const ir = (a: string) => {
    setCargar(false);
    navegar(a);
  };
  const actual = MENU.find((m) => (m.fin ? loc.pathname === m.a : loc.pathname.startsWith(m.a)));

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {MENU.map((m) => (
        <NavLink
          key={m.a}
          to={m.a}
          end={m.fin}
          onClick={() => setAbierto(false)}
          className={({ isActive }) =>
            `rounded-md border-l-2 px-3 py-2 text-sm transition-colors ${
              isActive ? "border-naranja bg-panel-2 text-texto" : "border-transparent text-apagado hover:text-texto"
            }`
          }
        >
          {m.t}
        </NavLink>
      ))}
    </nav>
  );

  const marca = (
    <div className="flex items-center gap-3">
      <Logo size={34} />
      <div className="leading-tight">
        <div className="titulo text-sm">Línea Industrial</div>
        <div className="text-xs text-apagado">Gestión</div>
      </div>
    </div>
  );

  const pie = (
    <div className="mt-auto border-t border-linea pt-3 text-xs text-apagado">
      <div className="truncate">{usuario?.nombre}</div>
      <button type="button" className="mt-1 hover:text-naranja" onClick={() => void salir()}>
        Cerrar sesión
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* Escritorio */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-linea bg-panel p-4 lg:flex">
        {marca}
        {nav}
        {pie}
      </aside>

      {/* Celular */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-linea bg-fondo/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <Logo size={28} />
          <span className="titulo text-sm">{actual?.t ?? "Línea Industrial"}</span>
        </div>
        <button
          type="button"
          className="rounded-md border border-linea px-3 py-1.5 text-sm"
          onClick={() => setAbierto(true)}
          aria-label="Abrir menú"
        >
          Menú
        </button>
      </header>
      {abierto && (
        <div className="fixed inset-0 z-50 bg-black/70 lg:hidden" onClick={() => setAbierto(false)}>
          <div className="flex h-full w-72 max-w-[85vw] flex-col gap-6 bg-panel p-4" onClick={(e) => e.stopPropagation()}>
            {marca}
            {nav}
            {pie}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:py-8">
        <Outlet />
      </main>

      {/* Celular: barra de abajo con lo que más se usa */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-linea bg-fondo/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {[
          { a: "/", t: "Inicio", i: "⌂", fin: true },
          { a: "/ventas", t: "Ventas", i: "🧾" },
        ].map((m) => (
          <NavLink key={m.a} to={m.a} end={m.fin} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? "text-naranja" : "text-apagado"}`}>
            <span className="text-lg leading-none">{m.i}</span>
            {m.t}
          </NavLink>
        ))}
        <button type="button" onClick={() => setCargar(true)} className="flex flex-col items-center justify-center" aria-label="Cargar">
          <span className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full border-4 border-fondo bg-naranja text-3xl leading-none text-black shadow-lg">+</span>
        </button>
        <NavLink to="/caja" className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? "text-naranja" : "text-apagado"}`}>
          <span className="text-lg leading-none">$</span>
          Caja
        </NavLink>
        <button type="button" onClick={() => setAbierto(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-apagado">
          <span className="text-lg leading-none">☰</span>
          Más
        </button>
      </nav>

      {cargar && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 lg:hidden" onClick={() => setCargar(false)}>
          <div className="w-full rounded-t-2xl border-t border-linea bg-panel p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="titulo mb-3 text-sm text-apagado">¿Qué querés cargar?</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { t: "Venta", d: "Con seña o pago", a: "/ventas?nueva=1", fuerte: true },
                { t: "Presupuesto", d: "Para mandar al cliente", a: "/ventas?nueva=presupuesto", fuerte: true },
                { t: "Entró plata", d: "Cobro u otro ingreso", a: "/caja?ingreso=1" },
                { t: "Salió plata", d: "Gasto o pago", a: "/caja?gasto=1" },
                { t: "Compra", d: "A un proveedor", a: "/compras?nueva=1" },
                { t: "Pase", d: "Entre billeteras", a: "/caja?pase=1" },
              ].map((o) => (
                <button
                  key={o.t}
                  type="button"
                  onClick={() => ir(o.a)}
                  className={`rounded-xl border px-3 py-3 text-left ${o.fuerte ? "border-naranja bg-naranja/10" : "border-linea bg-panel-2"}`}
                >
                  <div className="font-semibold">{o.t}</div>
                  <div className="text-xs text-apagado">{o.d}</div>
                </button>
              ))}
            </div>
            <button type="button" className="mt-3 w-full rounded-lg border border-linea py-2.5 text-sm text-apagado" onClick={() => setCargar(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
