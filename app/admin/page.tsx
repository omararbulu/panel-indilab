import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { daysUntil, formatDate, formatSoles, PLAN_LABELS, renewalHint } from "@/lib/commercial";
import { creditsFor, describeCredit } from "@/lib/credit";
import { listClients } from "@/lib/db";
import { requireAdminPage } from "@/lib/session";
import NewClientForm from "./new-client-form";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireAdminPage();
  const clients = await listClients();
  const credits = await creditsFor(clients.map((c) => c.id));

  const lowCredit = clients.filter((c) => {
    const info = credits.get(c.id);
    return !info || !info.ok || info.level !== "bien";
  });
  const renewals = clients
    .map((c) => ({ c, days: daysUntil(c.renewalDate) }))
    .filter(({ days }) => days !== null && days <= 30)
    .sort((a, b) => (a.days ?? 0) - (b.days ?? 0));

  // Ingresos por renovación de los próximos 12 meses
  const nextYear = clients.filter((c) => {
    const d = daysUntil(c.renewalDate);
    return d !== null && d >= 0 && d <= 365;
  });
  const renewalTotal = nextYear.reduce((sum, c) => sum + (c.renewalPrice ?? 0), 0);

  return (
    <main className="wrap stack">
      <div className="header">
        <div>
          <h1>Clientes</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {clients.length} {clients.length === 1 ? "cliente" : "clientes"}
            {renewalTotal > 0 && <> · Renovaciones de los próximos 12 meses: {formatSoles(renewalTotal)}</>}
          </p>
        </div>
        <LogoutButton />
      </div>

      {renewals.length > 0 && (
        <div className="notice warn">
          <strong>Renovaciones próximas:</strong>{" "}
          {renewals.map(({ c, days }) => `${c.name} (${renewalHint(days).text.toLowerCase()})`).join(", ")}
        </div>
      )}
      {lowCredit.length > 0 && (
        <div className="notice warn">
          <strong>Saldo por revisar:</strong> {lowCredit.map((c) => c.name).join(", ")}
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
              const credit = describeCredit(info);
              const creditLevel = info.ok ? info.level : "error";
              const renewal = renewalHint(daysUntil(c.renewalDate));
              return (
                <li key={c.id}>
                  <div>
                    <div className="addr">{c.name}</div>
                    <div className="muted">
                      {c.domain} · {PLAN_LABELS[c.plan]} · {formatSoles(c.price)}
                    </div>
                    <div className="credit-line">
                      <span className={`chip renewal ${renewal.level}`}>{renewal.text}</span>
                      <span className="muted">
                        {formatDate(c.renewalDate)} · {formatSoles(c.renewalPrice)}
                      </span>
                    </div>
                    <div className="credit-line">
                      <span className={`chip credit ${creditLevel}`}>{credit.text}</span>
                      <span className="muted">{credit.hint}</span>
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
