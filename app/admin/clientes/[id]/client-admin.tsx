"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/http";
import SecretBox from "@/components/SecretBox";

type Step = { label: string; status: "ok" | "creado" | "pendiente" | "conflicto" | "error"; detail?: string };
type ClientInfo = { id: number; name: string; domain: string; maxMailboxes: number; protectedMailboxes: string };

const STATUS_TEXT: Record<Step["status"], string> = {
  ok: "Listo",
  creado: "Creado",
  pendiente: "Pendiente",
  conflicto: "Revisar",
  error: "Error",
};

export default function ClientAdmin({ client, users }: { client: ClientInfo; users: { id: number; email: string }[] }) {
  const router = useRouter();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState<{ title: string; user: string; password: string } | null>(null);

  // Edición
  const [name, setName] = useState(client.name);
  const [max, setMax] = useState(String(client.maxMailboxes));
  const [protectedList, setProtectedList] = useState(client.protectedMailboxes);
  const [newKey, setNewKey] = useState("");
  const [saved, setSaved] = useState(false);

  // Accesos
  const [accessEmail, setAccessEmail] = useState("");

  async function run<T>(key: string, fn: () => Promise<T>) {
    setBusy(key);
    setError("");
    try {
      return await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const setup = () =>
    run("setup", async () => {
      setSteps(null);
      const r = await api<{ steps: Step[] }>(`/api/admin/clients/${client.id}/setup`, {});
      setSteps(r.steps);
      router.refresh();
    });

  const status = () =>
    run("status", async () => {
      setSteps(null);
      const r = await api<{ steps: Step[] }>(`/api/admin/clients/${client.id}/status`, {});
      setSteps(r.steps);
    });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    return run("save", async () => {
      await api(`/api/admin/clients/${client.id}`, {
        name,
        maxMailboxes: max,
        protectedMailboxes: protectedList,
        apiKey: newKey || undefined,
      });
      setNewKey("");
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      router.refresh();
    });
  };

  const addAccess = (e: React.FormEvent) => {
    e.preventDefault();
    return run("access", async () => {
      const r = await api<{ email: string; password: string }>(`/api/admin/clients/${client.id}/users`, { email: accessEmail });
      setSecret({ title: "Acceso creado para", user: r.email, password: r.password });
      setAccessEmail("");
      router.refresh();
    });
  };

  const resetAccess = (u: { id: number; email: string }) => {
    if (!window.confirm(`¿Generar una contraseña nueva para el acceso de ${u.email}?`)) return;
    return run(`reset-${u.id}`, async () => {
      const r = await api<{ password: string }>(`/api/admin/clients/${client.id}/users/reset`, { userId: u.id });
      setSecret({ title: "Contraseña nueva para", user: u.email, password: r.password });
    });
  };

  const removeAccess = (u: { id: number; email: string }) => {
    if (!window.confirm(`¿Quitar el acceso al panel de ${u.email}? Sus correos no se tocan.`)) return;
    return run(`del-${u.id}`, async () => {
      await api(`/api/admin/clients/${client.id}/users/delete`, { userId: u.id });
      router.refresh();
    });
  };

  return (
    <>
      {error && <div className="notice error">{error}</div>}
      {secret && <SecretBox {...secret} onClose={() => setSecret(null)} />}

      <section className="card stack">
        <div className="header">
          <h2 style={{ margin: 0 }}>Dominio y DNS</h2>
          <Link className="button" href={`/correos?cliente=${client.id}`}>Ver sus correos</Link>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Configurar crea en Cloudflare los registros que falten y da de alta el dominio en Purelymail.
          Se puede repetir sin riesgo: no borra ni duplica registros.
        </p>
        <div className="row">
          <button className="primary" onClick={setup} disabled={busy !== null}>
            {busy === "setup" ? "Configurando…" : "Configurar dominio"}
          </button>
          <button onClick={status} disabled={busy !== null}>
            {busy === "status" ? "Revisando…" : "Revisar estado"}
          </button>
        </div>
        {steps && (
          <ul className="steps">
            {steps.map((s, i) => (
              <li key={i} className={`step ${s.status}`}>
                <span className="chip">{STATUS_TEXT[s.status]}</span>
                <span>
                  {s.label}
                  {s.detail && <span className="muted"> · {s.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Accesos al panel del cliente</h2>
        <p className="muted" style={{ margin: 0 }}>
          Personas del cliente que pueden entrar a ver y crear sus correos. Usa un correo personal o que no dependa de este dominio.
        </p>
        {users.length > 0 && (
          <ul className="list">
            {users.map((u) => (
              <li key={u.id}>
                <span className="addr">{u.email}</span>
                <div className="actions">
                  <button onClick={() => resetAccess(u)} disabled={busy !== null}>Nueva contraseña</button>
                  <button className="danger" onClick={() => removeAccess(u)} disabled={busy !== null}>Quitar</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <form className="row" onSubmit={addAccess}>
          <div className="grow">
            <label htmlFor="acc-email">Correo de la persona</label>
            <input id="acc-email" className="plain" type="email" value={accessEmail}
              onChange={(e) => setAccessEmail(e.target.value)} placeholder="gerente@gmail.com" />
          </div>
          <button type="submit" disabled={busy !== null || !accessEmail}>
            {busy === "access" ? "Creando…" : "Dar acceso"}
          </button>
        </form>
      </section>

      <form className="card stack" onSubmit={save}>
        <h2 style={{ margin: 0 }}>Datos del cliente</h2>
        <div className="grid2">
          <div>
            <label htmlFor="ed-name">Nombre</label>
            <input id="ed-name" className="plain" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="ed-max">Tope de correos</label>
            <input id="ed-max" className="plain" type="number" min={1} max={200} value={max} onChange={(e) => setMax(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="ed-prot">Correos protegidos (separados por coma)</label>
          <input id="ed-prot" className="plain" value={protectedList} onChange={(e) => setProtectedList(e.target.value)}
            placeholder={`indilab@${client.domain}`} />
        </div>
        <div>
          <label htmlFor="ed-key">Reemplazar API key de Purelymail (opcional)</label>
          <input id="ed-key" className="plain" type="password" autoComplete="off" value={newKey}
            onChange={(e) => setNewKey(e.target.value)} placeholder="Déjalo vacío para mantener la actual" />
        </div>
        <div className="row">
          <button type="submit" disabled={busy !== null}>{busy === "save" ? "Guardando…" : "Guardar cambios"}</button>
          {saved && <span className="muted">Guardado</span>}
        </div>
      </form>
    </>
  );
}
