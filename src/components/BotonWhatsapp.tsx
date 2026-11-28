import { useState } from "react";
import { copiar } from "../lib/whatsapp";
import { Boton, Modal } from "./ui";

/** "Copiar para WhatsApp": copia el texto con formato; si el navegador no deja, lo muestra para copiarlo a mano. */
export function BotonWhatsapp({ texto, etiqueta = "Copiar para WhatsApp" }: { texto: () => string; etiqueta?: string }) {
  const [copiado, setCopiado] = useState(false);
  const [manual, setManual] = useState<string | null>(null);

  async function clic() {
    const t = texto();
    if (await copiar(t)) {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } else setManual(t);
  }

  return (
    <>
      <Boton variante="secundario" onClick={() => void clic()}>
        {copiado ? "✓ Copiado, pegalo en WhatsApp" : etiqueta}
      </Boton>
      <Modal titulo="Copiá el texto" abierto={!!manual} onCerrar={() => setManual(null)}>
        <p className="mb-2 text-sm text-apagado">El navegador no dejó copiar solo. Mantené apretado el texto, elegí Copiar y pegalo en WhatsApp.</p>
        <textarea className="campo font-mono text-xs" rows={14} readOnly value={manual ?? ""} onFocus={(e) => e.target.select()} />
      </Modal>
    </>
  );
}
