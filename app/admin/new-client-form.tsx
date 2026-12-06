"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/http";
import CommercialFields, { emptyCommercial, type CommercialForm } from "@/components/CommercialFields";

export default function NewClientForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [max, setMax] = useState("5");
  const [protectedList, setProtectedList] = useState("");
  const [commercial, setCommercial] = useState<CommercialForm>(emptyCommercial());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ id: number }>("/api/admin/clients", {
        name,
        domain,
        apiKey,
        maxMailboxes: max,
        protectedMailboxes: protectedList,
        ...commercial,
      });
      router.push(`/admin/clientes/${r.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2 style={{ margin: 0 }}>Nuevo cliente</h2>
      <p className="muted" style={{ margin: 0 }}>
        Antes: compra el dominio, agrégalo a Cloudflare y crea la cuenta del cliente en Purelymail.
      </p>
      <div className="grid2">
        <div>
          <label htmlFor="nc-name">Nombre del cliente</label>
          <input id="nc-name" className="plain" value={name} onChange={(e) => setName(e.target.value)} placeholder="Empresa S.A.C." />
        </div>
        <div>
          <label htmlFor="nc-domain">Dominio</label>
          <input id="nc-domain" className="plain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="empresa.com" />
        </div>
      </div>
      <div>
        <label htmlFor="nc-key">API key de Purelymail del cliente</label>
        <input id="nc-key" className="plain" type="password" autoComplete="off" value={apiKey}
          onChange={(e) => setApiKey(e.target.value)} placeholder="Se guarda cifrada" />
      </div>
      <div className="grid2">
        <div>
          <label htmlFor="nc-max">Tope de correos del plan</label>
          <input id="nc-max" className="plain" type="number" min={1} max={200} value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <div>
          <label htmlFor="nc-prot">Correos protegidos (opcional)</label>
          <input id="nc-prot" className="plain" value={protectedList} onChange={(e) => setProtectedList(e.target.value)}
            placeholder="indilab@empresa.com" />
        </div>
      </div>

      <h3 className="subhead">Datos comerciales</h3>
      <CommercialFields idPrefix="nc" value={commercial} onChange={setCommercial} />

      {error && <div className="notice error">{error}</div>}
      <div>
        <button className="primary" type="submit" disabled={busy || !name || !domain || !apiKey}>
          {busy ? "Comprobando la API key…" : "Agregar cliente"}
        </button>
      </div>
    </form>
  );
}
