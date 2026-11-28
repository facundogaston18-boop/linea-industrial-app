import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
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
  const loc = useLocation();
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

      <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
}
