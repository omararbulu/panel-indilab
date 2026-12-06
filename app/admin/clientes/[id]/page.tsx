import Link from "next/link";
import { notFound } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import { daysUntil, formatDate, formatSoles, PLAN_LABELS, renewalHint } from "@/lib/commercial";
import { creditFor, describeCredit } from "@/lib/credit";
import { getClient, listClientUsers, recentAudit } from "@/lib/db";
import { requireAdminPage } from "@/lib/session";
import ClientAdmin from "./client-admin";
import CommercialFormCard from "./commercial-form";

export const dynamic = "force-dynamic";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const id = Number.parseInt((await params).id, 10);
  const client = Number.isFinite(id) ? await getClient(id) : null;
  if (!client) notFound();

  const [users, log, credit] = await Promise.all([listClientUsers(id), recentAudit(id), creditFor(id)]);
  const creditText = describeCredit(credit);
  const creditLevel = credit.ok ? credit.level : "error";
  const renewal = renewalHint(daysUntil(client.renewalDate));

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
        <h2>Resumen</h2>
        <dl className="summary">
          <div>
            <dt>Paquete</dt>
            <dd>{PLAN_LABELS[client.plan]} · {formatSoles(client.price)}</dd>
          </div>
          <div>
            <dt>Alta</dt>
            <dd>{formatDate(client.startDate)}</dd>
          </div>
          <div>
            <dt>Renovación</dt>
            <dd>
              {formatDate(client.renewalDate)} · {formatSoles(client.renewalPrice)}
              <div><span className={`chip renewal ${renewal.level}`}>{renewal.text}</span></div>
            </dd>
          </div>
          <div>
            <dt>Saldo en Purelymail</dt>
            <dd>
              <span className={`chip credit ${creditLevel}`}>{creditText.text}</span>
              <div className="muted small-text">{creditText.hint}</div>
            </dd>
          </div>
          {(client.contactName || client.contactPhone) && (
            <div>
              <dt>Contacto</dt>
              <dd>{[client.contactName, client.contactPhone].filter(Boolean).join(" · ")}</dd>
            </div>
          )}
        </dl>
        {client.includes && <p className="muted" style={{ marginBottom: 0 }}>Incluye: {client.includes}</p>}
        {client.notes && <p className="notes">{client.notes}</p>}
      </section>

      <CommercialFormCard
        clientId={client.id}
        initial={{
          plan: client.plan,
          price: client.price === null ? "" : String(client.price),
          renewalPrice: client.renewalPrice === null ? "" : String(client.renewalPrice),
          includes: client.includes,
          startDate: client.startDate ?? "",
          renewalDate: client.renewalDate ?? "",
          contactName: client.contactName,
          contactPhone: client.contactPhone,
          notes: client.notes,
        }}
      />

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
