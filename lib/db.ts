import "server-only";
import postgres from "postgres";
import { env } from "./env";

type Sql = ReturnType<typeof postgres>;

const globalForDb = globalThis as unknown as { __sql?: Sql; __schemaReady?: Promise<void> };

function client(): Sql {
  if (!globalForDb.__sql) {
    const url = env("DATABASE_URL");
    const local = /localhost|127\.0\.0\.1/.test(url);
    globalForDb.__sql = postgres(url, {
      ssl: local ? false : "require",
      max: 3,
      idle_timeout: 20,
      prepare: false, // compatible con el pooler de Neon
    });
  }
  return globalForDb.__sql;
}

/** Crea las tablas la primera vez. No hace falta correr ningún script aparte. */
async function ensureSchema(sql: Sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS clients (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL UNIQUE,
      pm_key_enc TEXT NOT NULL,
      max_mailboxes INTEGER NOT NULL DEFAULT 5,
      protected_mailboxes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS client_users (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS audit_log (
      id SERIAL PRIMARY KEY,
      at TIMESTAMPTZ NOT NULL DEFAULT now(),
      actor TEXT NOT NULL,
      client_id INTEGER,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT ''
    )`;
}

export async function db(): Promise<Sql> {
  const sql = client();
  if (!globalForDb.__schemaReady) {
    globalForDb.__schemaReady = ensureSchema(sql).catch((err) => {
      globalForDb.__schemaReady = undefined;
      throw err;
    });
  }
  await globalForDb.__schemaReady;
  return sql;
}

// ---------- Tipos ----------

export type Client = {
  id: number;
  name: string;
  domain: string;
  maxMailboxes: number;
  protectedMailboxes: string[];
  createdAt: Date;
};

type ClientRow = {
  id: number;
  name: string;
  domain: string;
  pm_key_enc: string;
  max_mailboxes: number;
  protected_mailboxes: string;
  created_at: Date;
};

function toClient(row: ClientRow): Client {
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    maxMailboxes: row.max_mailboxes,
    protectedMailboxes: row.protected_mailboxes
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    createdAt: row.created_at,
  };
}

// ---------- Clientes ----------

export async function listClients(): Promise<Client[]> {
  const sql = await db();
  const rows = await sql<ClientRow[]>`SELECT * FROM clients ORDER BY name`;
  return rows.map(toClient);
}

export async function getClient(id: number): Promise<Client | null> {
  const sql = await db();
  const rows = await sql<ClientRow[]>`SELECT * FROM clients WHERE id = ${id}`;
  return rows[0] ? toClient(rows[0]) : null;
}

export async function getClientKeyEncrypted(id: number): Promise<string | null> {
  const sql = await db();
  const rows = await sql<{ pm_key_enc: string }[]>`SELECT pm_key_enc FROM clients WHERE id = ${id}`;
  return rows[0]?.pm_key_enc ?? null;
}

export async function createClient(input: {
  name: string;
  domain: string;
  pmKeyEnc: string;
  maxMailboxes: number;
  protectedMailboxes: string;
}): Promise<number> {
  const sql = await db();
  const rows = await sql<{ id: number }[]>`
    INSERT INTO clients (name, domain, pm_key_enc, max_mailboxes, protected_mailboxes)
    VALUES (${input.name}, ${input.domain}, ${input.pmKeyEnc}, ${input.maxMailboxes}, ${input.protectedMailboxes})
    RETURNING id`;
  return rows[0].id;
}

export async function updateClient(
  id: number,
  input: { name: string; maxMailboxes: number; protectedMailboxes: string; pmKeyEnc?: string },
) {
  const sql = await db();
  if (input.pmKeyEnc) {
    await sql`
      UPDATE clients SET name = ${input.name}, max_mailboxes = ${input.maxMailboxes},
        protected_mailboxes = ${input.protectedMailboxes}, pm_key_enc = ${input.pmKeyEnc}
      WHERE id = ${id}`;
  } else {
    await sql`
      UPDATE clients SET name = ${input.name}, max_mailboxes = ${input.maxMailboxes},
        protected_mailboxes = ${input.protectedMailboxes}
      WHERE id = ${id}`;
  }
}

// ---------- Accesos de clientes ----------

export type ClientUser = { id: number; clientId: number; email: string; createdAt: Date };

export async function listClientUsers(clientId: number): Promise<ClientUser[]> {
  const sql = await db();
  const rows = await sql<{ id: number; client_id: number; email: string; created_at: Date }[]>`
    SELECT id, client_id, email, created_at FROM client_users WHERE client_id = ${clientId} ORDER BY email`;
  return rows.map((r) => ({ id: r.id, clientId: r.client_id, email: r.email, createdAt: r.created_at }));
}

export async function findClientUserByEmail(email: string) {
  const sql = await db();
  const rows = await sql<{ id: number; client_id: number; password_hash: string }[]>`
    SELECT id, client_id, password_hash FROM client_users WHERE email = ${email}`;
  return rows[0] ?? null;
}

export async function createClientUser(clientId: number, email: string, passwordHash: string) {
  const sql = await db();
  await sql`
    INSERT INTO client_users (client_id, email, password_hash)
    VALUES (${clientId}, ${email}, ${passwordHash})`;
}

export async function setClientUserPassword(clientId: number, userId: number, passwordHash: string) {
  const sql = await db();
  const rows = await sql`
    UPDATE client_users SET password_hash = ${passwordHash}
    WHERE id = ${userId} AND client_id = ${clientId} RETURNING id`;
  return rows.length > 0;
}

export async function deleteClientUser(clientId: number, userId: number) {
  const sql = await db();
  await sql`DELETE FROM client_users WHERE id = ${userId} AND client_id = ${clientId}`;
}

// ---------- Registro ----------

export async function audit(actor: string, clientId: number | null, action: string, detail = "") {
  try {
    const sql = await db();
    await sql`INSERT INTO audit_log (actor, client_id, action, detail) VALUES (${actor}, ${clientId}, ${action}, ${detail})`;
  } catch (err) {
    console.error("[panel] no se pudo guardar el registro", err);
  }
}

export async function recentAudit(clientId: number, limit = 15) {
  const sql = await db();
  return sql<{ at: Date; actor: string; action: string; detail: string }[]>`
    SELECT at, actor, action, detail FROM audit_log WHERE client_id = ${clientId}
    ORDER BY at DESC LIMIT ${limit}`;
}
