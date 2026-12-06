"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import CommercialFields, { type CommercialForm } from "@/components/CommercialFields";
import { api } from "@/components/http";

export default function CommercialFormCard({ clientId, initial }: { clientId: number; initial: CommercialForm }) {
  const router = useRouter();
  const [value, setValue] = useState<CommercialForm>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/clients/${clientId}/commercial`, value);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <details>
        <summary><h2 style={{ display: "inline", margin: 0 }}>Datos comerciales</h2>
          <span className="muted"> · paquete, precios, fechas, contacto y notas</span></summary>
        <div className="stack" style={{ marginTop: 16 }}>
          <CommercialFields idPrefix="cm" value={value} onChange={setValue} />
          {error && <div className="notice error">{error}</div>}
          <div className="row">
            <button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar datos comerciales"}</button>
            {saved && <span className="muted">Guardado</span>}
          </div>
        </div>
      </details>
    </form>
  );
}
