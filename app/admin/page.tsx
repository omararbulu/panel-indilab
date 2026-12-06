import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { creditsFor, describeCredit } from "@/lib/credit";
import { listClients } from "@/lib/db";
import { requireAdminPage } from "@/lib/session";
import NewClientForm from "./new-client-form";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireAdminPage();
  const clients = await listClients();
  const credits = await creditsFor(clients.map((c) => c.id));

  const needAttention = clients.filter((c) => {
    const info = credits.get(c.id);
    return !info || !info.ok || info.level !== "bien";
  });

  return (
    <main className="wrap stack">
      <div className="header">
        <div>
          <h1>Clientes</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {clients.length} {clients.length === 1 ? "cliente" : "clientes"} · Panel de administrador
          </p>
        </div>
        <LogoutButton />
      </div>

      {needAttention.length > 0 && (
        <div className="notice warn">
          <strong>
            {needAttention.length === 1
              ? "1 cliente necesita revisión de saldo:"
              : `${needAttention.length} clientes necesitan revisión de saldo:`}
          </strong>{" "}
          {needAttention.map((c) => c.name).join(", ")}
        </div>
      )}

      <section className="card">
        <h2>Tus clientes</h2>
        {clients.length === 0 ? (
          <p className="muted">Todavía no hay clientes. Agrega el primero abajo.</p>
        ) : (
          <ul className="list">
            {clients.map((c) => {
              const info = credits.get(c.id)!;
              const { text, hint } = describeCredit(info);
              const level = info.ok ? info.level : "error";
              return (
                <li key={c.id}>
                  <div>
                    <div className="addr">{c.name}</div>
                    <div className="muted">{c.domain} · hasta {c.maxMailboxes} correos</div>
                    <div className="credit-line">
                      <span className={`chip credit ${level}`}>{text}</span>
                      <span className="muted">{hint}</span>
                    </div>
                  </div>
                  <Link className="button" href={`/admin/clientes/${c.id}`}>Abrir</Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <NewClientForm />
    </main>
  );
}
