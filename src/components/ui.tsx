import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { aNumero, plata } from "../lib/format";

export function Boton({
  variante = "primario",
  className = "",
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "secundario" | "peligro" | "fantasma" }) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-md px-4 min-h-[2.6rem] text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
  const estilos = {
    primario: "bg-naranja text-black hover:bg-naranja-hondo hover:text-white",
    secundario: "border border-linea bg-panel-2 text-texto hover:border-perla",
    peligro: "border border-rojo/50 text-rojo hover:bg-rojo/10",
    fantasma: "text-perla hover:text-naranja",
  }[variante];
  return <button type="button" className={`${base} ${estilos} ${className}`} {...p} />;
}

export function Campo({ etiqueta, children, ayuda, className = "" }: { etiqueta: string; children: ReactNode; ayuda?: string; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${className}`}>
      <span className="text-apagado">{etiqueta}</span>
      {children}
      {ayuda && <span className="text-xs text-apagado">{ayuda}</span>}
    </label>
  );
}

/** Input de plata: acepta "150.000", "150000" o "150.000,50". */
export function InputPlata({
  valor,
  onCambio,
  autoFocus,
  placeholder = "$ 0",
}: {
  valor: number;
  onCambio: (n: number) => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const [txt, setTxt] = useState(valor ? formatoMiles(valor) : "");
  useEffect(() => {
    if (aNumero(txt) !== valor) setTxt(valor ? formatoMiles(valor) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <input
      className="campo num text-right"
      inputMode="decimal"
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={txt}
      onChange={(e) => {
        setTxt(e.target.value);
        onCambio(aNumero(e.target.value));
      }}
      onBlur={() => setTxt(valor ? formatoMiles(valor) : "")}
    />
  );
}

function formatoMiles(n: number) {
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
}

export function Plata({ n, color = false, className = "" }: { n: number | string | null | undefined; color?: boolean; className?: string }) {
  const v = Number(n ?? 0);
  const c = color ? (v > 0 ? "text-verde" : v < 0 ? "text-rojo" : "text-apagado") : "";
  return <span className={`num whitespace-nowrap ${c} ${className}`}>{plata(v)}</span>;
}

export function Modal({
  titulo,
  abierto,
  onCerrar,
  children,
  ancho = "max-w-lg",
  pie,
}: {
  titulo: string;
  abierto: boolean;
  onCerrar: () => void;
  children: ReactNode;
  ancho?: string;
  /** Botones de abajo: quedan siempre a la vista (en el celular, pegados al borde). */
  pie?: ReactNode;
}) {
  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", f);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", f);
      document.body.style.overflow = "";
    };
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onMouseDown={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`flex h-[100dvh] w-full ${ancho} flex-col border-linea bg-panel sm:h-auto sm:max-h-[92dvh] sm:rounded-xl sm:border`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-linea px-5 py-3">
          <h2 className="titulo text-lg">{titulo}</h2>
          <button type="button" onClick={onCerrar} className="-mr-2 p-2 text-apagado hover:text-texto" aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {pie && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-linea px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">{pie}</div>
        )}
      </div>
    </div>
  );
}

export function Encabezado({ titulo, sub, acciones }: { titulo: string; sub?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="titulo text-2xl sm:text-3xl">{titulo}</h1>
        {sub && <p className="mt-1 text-sm text-apagado">{sub}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );
}

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-linea bg-panel ${className}`}>{children}</div>;
}

export function Dato({ etiqueta, children, acento = false }: { etiqueta: string; children: ReactNode; acento?: boolean }) {
  return (
    <Tarjeta className={`p-4 ${acento ? "border-naranja/60" : ""}`}>
      <div className="text-xs uppercase tracking-wider text-apagado">{etiqueta}</div>
      <div className="mt-1 text-xl font-semibold sm:text-2xl">{children}</div>
    </Tarjeta>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-apagado">{children}</div>;
}

export function ErrorMsg({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <div className="rounded-md border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">{msg}</div>;
}

export function Cargando() {
  return <div className="px-4 py-10 text-center text-sm text-apagado">Cargando…</div>;
}

export function Insignia({ children, tono = "gris" }: { children: ReactNode; tono?: "gris" | "naranja" | "verde" | "rojo" }) {
  const t = {
    gris: "border-linea text-perla",
    naranja: "border-naranja/50 text-naranja",
    verde: "border-verde/40 text-verde",
    rojo: "border-rojo/40 text-rojo",
  }[tono];
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${t}`}>{children}</span>;
}

export function Buscador({ valor, onCambio, placeholder = "Buscar…" }: { valor: string; onCambio: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="search"
      className="campo max-w-xs"
      placeholder={placeholder}
      value={valor}
      onChange={(e) => onCambio(e.target.value)}
    />
  );
}

export function Pestanas<T extends string>({
  opciones,
  valor,
  onCambio,
}: {
  opciones: { valor: T; etiqueta: string }[];
  valor: T;
  onCambio: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-linea bg-panel p-1">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          onClick={() => onCambio(o.valor)}
          className={`rounded-md px-3 py-1.5 text-sm ${valor === o.valor ? "bg-panel-2 text-naranja" : "text-apagado hover:text-texto"}`}
        >
          {o.etiqueta}
        </button>
      ))}
    </div>
  );
}

export function normalizar(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}
