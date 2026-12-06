"use client";

import { useState } from "react";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.redirect) {
      window.location.href = data.redirect;
      return;
    }
    setError(data.error || "No se pudo ingresar.");
    setBusy(false);
  }

  return (
    <main className="wrap">
      <form className="card stack login" onSubmit={submit}>
        <div>
          <h1>Panel de correos</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>Indilab</p>
        </div>
        <div>
          <label htmlFor="email">Correo</label>
          <input id="email" className="plain" type="email" autoComplete="username"
            value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </div>
        <div>
          <label htmlFor="password">Contraseña</label>
          <input id="password" className="plain" type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="notice error">{error}</div>}
        <button className="primary" type="submit" disabled={busy || !email || !password}>
          {busy ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
    </main>
  );
}
