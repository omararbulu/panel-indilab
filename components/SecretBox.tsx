"use client";

import { useState } from "react";

/** Muestra una contraseña una sola vez, con botón para copiar. */
export default function SecretBox({
  title,
  user,
  password,
  onClose,
}: {
  title: string;
  user: string;
  password: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${user}\n${password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* el texto igual se puede seleccionar a mano */
    }
  }

  return (
    <div className="notice ok">
      <strong>
        {title} {user}
      </strong>
      <div>
        <span className="secret">{password}</span>{" "}
        <button onClick={copy}>{copied ? "Copiado" : "Copiar usuario y contraseña"}</button>
      </div>
      <div className="muted">
        Guárdala ahora: no se volverá a mostrar. Entrégala a la persona por un canal privado.
      </div>
      <button className="link" onClick={onClose}>Ya la guardé</button>
    </div>
  );
}
