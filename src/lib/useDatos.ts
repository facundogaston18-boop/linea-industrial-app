import { useCallback, useEffect, useRef, useState } from "react";

/** Carga datos con una función async y permite recargarlos. */
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const ultima = useRef(0);

  const recargar = useCallback(async () => {
    const id = ++ultima.current;
    setCargando(true);
    try {
      const r = await cargar();
      if (id === ultima.current) {
        setData(r);
        setError(null);
      }
    } catch (e) {
      if (id === ultima.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === ultima.current) setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  return { data, error, cargando, recargar };
}

/** Lanza el error de una respuesta de Supabase o devuelve sus datos. */
export function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(traducirError(r.error.message));
  return r.data as T;
}

export function traducirError(msg: string): string {
  if (msg.includes("row-level security")) return "No tenés permiso para hacer esto.";
  if (msg.includes("violates foreign key")) return "No se puede: hay otros registros que lo usan.";
  if (msg.includes("Invalid login credentials")) return "Mail o contraseña incorrectos.";
  return msg;
}
