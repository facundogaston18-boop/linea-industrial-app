import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Route, Routes } from "react-router-dom";
import "./styles.css";
import { AuthProvider, useAuth } from "./lib/auth";
import { supabaseConfigurado } from "./lib/supabase";
import { Layout } from "./components/Layout";
import { Login, SinAcceso } from "./pages/Login";
import { Inicio } from "./pages/Inicio";
import { Ventas } from "./pages/Ventas";
import { VentaDetalle } from "./pages/VentaDetalle";
import { Contactos } from "./pages/Contactos";
import { Caja } from "./pages/Caja";
import { Compras } from "./pages/Compras";
import { CompraDetalle } from "./pages/CompraDetalle";
import { CuentasCorrientes } from "./pages/CuentasCorrientes";
import { CuentaContacto } from "./pages/CuentaContacto";
import { Sueldos } from "./pages/Sueldos";
import { Ajustes } from "./pages/Ajustes";
import { Productos } from "./pages/Productos";
import { Cargando } from "./components/ui";

function App() {
  const { session, usuario, cargando } = useAuth();
  if (!supabaseConfigurado) {
    return <div className="p-8 text-center text-apagado">Falta configurar la conexión a Supabase.</div>;
  }
  if (cargando) return <Cargando />;
  if (!session) return <Login />;
  if (!usuario || !usuario.activo) return <SinAcceso />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="ventas" element={<Ventas />} />
        <Route path="ventas/:id" element={<VentaDetalle />} />
        <Route path="clientes" element={<Contactos modo="cliente" />} />
        <Route path="proveedores" element={<Contactos modo="proveedor" />} />
        <Route path="caja" element={<Caja />} />
        <Route path="compras" element={<Compras />} />
        <Route path="compras/:id" element={<CompraDetalle />} />
        <Route path="cuentas-corrientes" element={<CuentasCorrientes />} />
        <Route path="cuentas-corrientes/:id" element={<CuentaContacto />} />
        <Route path="sueldos" element={<Sueldos />} />
        <Route path="productos" element={<Productos />} />
        <Route path="ajustes" element={<Ajustes />} />
        <Route path="*" element={<Inicio />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </AuthProvider>
  </StrictMode>,
);
