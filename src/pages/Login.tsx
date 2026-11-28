import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { traducirError } from "../lib/useDatos";
import { useAuth } from "../lib/auth";
import { Logo } from "../components/Logo";
import { Boton, Campo, ErrorMsg } from "../components/ui";

export function Login() {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [modo, setModo] = useState<"entrar" | "crear" | "olvide">("entrar");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setEnviando(true);
    if (modo === "entrar") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave });
      if (error) setError(traducirError(error.message));
    } else if (modo === "crear") {
      if (clave.length < 8) {
        setEnviando(false);
        return setError("La contraseña tiene que tener al menos 8 caracteres.");
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: clave,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      });
      if (error) setError(traducirError(error.message));
      else if (!data.session) setAviso("Te mandamos un mail para confirmar la cuenta. Después, el dueño te habilita.");
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + window.location.pathname,
      });
      if (error) setError(traducirError(error.message));
      else setAviso("Te mandamos un mail para elegir una contraseña nueva.");
    }
    setEnviando(false);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={enviar} className="w-full max-w-sm rounded-xl border border-linea bg-panel p-6">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo size={64} />
          <div>
            <div className="titulo text-xl">Línea Industrial</div>
            <div className="text-sm text-apagado">Gestión</div>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <Campo etiqueta="Mail">
            <input className="campo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Campo>
          {modo !== "olvide" && (
            <Campo etiqueta="Contraseña">
              <input
                className="campo"
                type="password"
                autoComplete={modo === "crear" ? "new-password" : "current-password"}
                required
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
            </Campo>
          )}
          <ErrorMsg msg={error} />
          {aviso && <div className="text-sm text-verde">{aviso}</div>}
          <Boton type="submit" disabled={enviando}>
            {modo === "entrar" ? "Entrar" : modo === "crear" ? "Crear cuenta" : "Mandarme el mail"}
          </Boton>
          {modo === "entrar" ? (
            <div className="flex justify-between text-sm">
              <button type="button" className="text-apagado hover:text-naranja" onClick={() => setModo("olvide")}>
                Me olvidé la contraseña
              </button>
              <button type="button" className="text-apagado hover:text-naranja" onClick={() => setModo("crear")}>
                Crear cuenta
              </button>
            </div>
          ) : (
            <button type="button" className="text-sm text-apagado hover:text-naranja" onClick={() => setModo("entrar")}>
              Volver
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export function SinAcceso() {
  const { session, salir } = useAuth();
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="max-w-sm rounded-xl border border-linea bg-panel p-6 text-center">
        <Logo size={48} />
        <p className="mt-4 text-sm">
          Tu usuario (<b>{session?.user.email}</b>) todavía no tiene acceso a la app. Pedile al dueño que te habilite.
        </p>
        <Boton variante="secundario" className="mt-4" onClick={() => void salir()}>
          Salir
        </Boton>
      </div>
    </div>
  );
}
