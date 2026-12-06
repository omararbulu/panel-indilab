import Link from "next/link";
import { notFound } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import { creditFor, describeCredit } from "@/lib/credit";
import { getClient, listClientUsers, recentAudit } from "@/lib/db";
import { requireAdminPage } from "@/lib/session";
import ClientAdmin from "./client-admin";

export const dynamic = "force-dynamic";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const id = Number.parseInt((await params).id, 10);
  const client = Number.isFinite(id) ? await getClient(id) : null;
  if (!client) notFound();

  const [users, log, credit] = await Promise.all([listClientUsers(id), recentAudit(id), creditFor(id)]);
  const creditText = describeCredit(credit);
  const creditLevel = credit.ok ? credit.level : "error";

  return (
    <main className="wrap stack">
      <div className="header">
        <div>
          <Link className="muted" href="/admin">← Clientes</Link>
          <h1 style={{ marginTop: 6 }}>{client.name}</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>{client.domain}</p>
        </div>
        <LogoutButton />
      </div>

      <section className="card">
        <h2>Saldo en Purelymail</h2>
        <div className="credit-line">
          <span className={`chip credit ${creditLevel}`}>{creditText.text}</span>
          <span className="muted">{creditText.hint}</span>
        </div>
      </section>

      <ClientAdmin
        client={{
          id: client.id,
          name: client.name,
          domain: client.domain,
          maxMailboxes: client.maxMailboxes,
          protectedMailboxes: client.protectedMailboxes.join(", "),
        }}
        users={users.map((u) => ({ id: u.id, email: u.email }))}
      />

      <section className="card">
        <h2>Actividad reciente</h2>
        {log.length === 0 ? (
          <p className="muted">Sin actividad todavía.</p>
        ) : (
          <ul className="list small">
            {log.map((l, i) => (
              <li key={i}>
                <span>
                  <strong>{l.action}</strong> {l.detail && <span className="muted">· {l.detail}</span>}
                </span>
                <span className="muted nowrap">
                  {l.actor} · {new Date(l.at).toLocaleString("es-PE", { timeZone: "America/Lima" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
