"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/http";
import LogoutButton from "@/components/LogoutButton";
import SecretBox from "@/components/SecretBox";

type Mailbox = { address: string; protected: boolean };
type Data = { clientId: number; clientName: string; domain: string; max: number; mailboxes: Mailbox[] };
type Secret = { title: string; user: string; password: string };

export default function MailboxPanel({ clientId, isAdmin }: { clientId?: number; isAdmin: boolean }) {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);

  const scope = clientId ? { clientId } : {};
  const listUrl = clientId ? `/api/mailboxes?cliente=${clientId}` : "/api/mailboxes";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api<Data>(listUrl));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [listUrl]);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("crear");
    setError("");
    setSecret(null);
    try {
      const r = await api<{ address: string; password: string }>("/api/mailboxes", { ...scope, name });
      setSecret({ title: "Correo creado:", user: r.address, password: r.password });
      setName("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function resetPassword(address: string) {
    if (!window.confirm(`¿Generar una contraseña nueva para ${address}? La anterior dejará de funcionar.`)) return;
    setBusy(address);
    setError("");
    setSecret(null);
    try {
      const r = await api<{ address: string; password: string }>("/api/mailboxes/password", { ...scope, address });
      setSecret({ title: "Contraseña nueva para", user: r.address, password: r.password });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(address: string) {
    const typed = window.prompt(
      `Se eliminará ${address} con todos sus correos. Esto no se puede deshacer.\n\nPara confirmar, escribe la dirección completa:`,
    );
    if (typed === null) return;
    setBusy(address);
    setError("");
    setSecret(null);
    try {
      await api("/api/mailboxes/delete", { ...scope, address, confirmation: typed });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const count = data?.mailboxes.length ?? 0;
  const full = data ? count >= data.max : false;

  return (
    <main className="wrap stack">
      <div className="header">
        <div>
          {isAdmin && data && (
            <Link className="muted" href={`/admin/clientes/${data.clientId}`}>← Volver al cliente</Link>
          )}
          <h1 style={{ marginTop: isAdmin ? 6 : 0 }}>Correos de {data?.clientName ?? "tu empresa"}</h1>
          {data && (
            <p className="muted" style={{ margin: "4px 0 0" }}>
              {count} de {data.max} correos de tu plan · @{data.domain}
            </p>
          )}
        </div>
        <LogoutButton />
      </div>

      {error && <div className="notice error">{error}</div>}
      {secret && <SecretBox {...secret} onClose={() => setSecret(null)} />}

      <form className="card" onSubmit={create}>
        <h2>Crear un correo</h2>
        <div className="row">
          <div className="grow">
            <label htmlFor="name">Nombre del correo</label>
            <div className="field">
              <input id="name" value={name}
                onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s/g, ""))}
                placeholder="ventas" autoComplete="off" disabled={!data || full} />
              <span className="suffix">@{data?.domain ?? "…"}</span>
            </div>
          </div>
          <button className="primary" type="submit" disabled={!name || busy !== null || full}>
            {busy === "crear" ? "Creando…" : "Crear"}
          </button>
        </div>
        {full && (
          <p className="muted" style={{ marginBottom: 0 }}>
            Llegaste al máximo de tu plan. Escríbenos si necesitas más correos.
          </p>
        )}
      </form>

      <section className="card">
        <div className="header" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Tus correos</h2>
          <button className="link" onClick={load} disabled={loading}>
            {loading ? "Cargando…" : "Actualizar"}
          </button>
        </div>
        {data && data.mailboxes.length === 0 && !loading && (
          <p className="muted">Todavía no hay correos en este dominio.</p>
        )}
        <ul className="list">
          {data?.mailboxes.map((m) => (
            <li key={m.address}>
              <span className="addr">{m.address}</span>
              {m.protected ? (
                <span className="tag">Cuenta de administración</span>
              ) : (
                <div className="actions">
                  <button onClick={() => resetPassword(m.address)} disabled={busy !== null}>
                    {busy === m.address ? "…" : "Nueva contraseña"}
                  </button>
                  <button className="danger" onClick={() => remove(m.address)} disabled={busy !== null}>
                    Eliminar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
