import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Usuario } from "./tipos";

interface AuthValor {
  session: Session | null;
  usuario: Usuario | null;
  cargando: boolean;
  esDueno: boolean;
  salir: () => Promise<void>;
}

const AuthCtx = createContext<AuthValor | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    const cargarUsuario = async (s: Session | null) => {
      if (!s) {
        if (vivo) setUsuario(null);
        return;
      }
      const { data } = await supabase
        .from("usuarios")
        .select("user_id, nombre, rol, activo")
        .eq("user_id", s.user.id)
        .maybeSingle();
      if (vivo) setUsuario((data as Usuario | null) ?? null);
    };

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!vivo) return;
      setSession(data.session);
      await cargarUsuario(data.session);
      if (vivo) setCargando(false);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      setSession(s);
      // Vino del mail de "me olvidé la contraseña": lo llevamos a elegir una nueva.
      if (evento === "PASSWORD_RECOVERY") window.location.hash = "#/ajustes";
      setTimeout(() => void cargarUsuario(s), 0);
    });
    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const valor = useMemo<AuthValor>(
    () => ({
      session,
      usuario,
      cargando,
      esDueno: usuario?.rol === "dueno" && usuario.activo,
      salir: async () => {
        await supabase.auth.signOut();
      },
    }),
    [session, usuario, cargando],
  );

  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("useAuth fuera de AuthProvider");
  return v;
}
