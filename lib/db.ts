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
  // Datos comerciales (agregados después: se suman a la tabla sin tocar lo que hay)
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'correo'`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS price NUMERIC(10,2)`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS renewal_price NUMERIC(10,2)`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS includes TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS start_date DATE`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS renewal_date DATE`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS contact_name TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT ''`;
  // Clientes ya creados: alta = fecha de creación, renovación = un año después
  await sql`UPDATE clients SET start_date = (created_at AT TIME ZONE 'America/Lima')::date WHERE start_date IS NULL`;
  await sql`UPDATE clients SET renewal_date = (start_date + INTERVAL '1 year')::date WHERE renewal_date IS NULL`;
  // Freno de intentos de ingreso compartido entre todas las instancias
  await sql`
    CREATE TABLE IF NOT EXISTS login_attempts (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      until TIMESTAMPTZ NOT NULL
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

export type Plan = "correo" | "correo-web" | "otro";

export type Commercial = {
  plan: Plan;
  price: number | null;
  renewalPrice: number | null;
  includes: string;
  startDate: string | null; // AAAA-MM-DD
  renewalDate: string | null; // AAAA-MM-DD
  contactName: string;
  contactPhone: string;
  notes: string;
};

export type Client = {
  id: number;
  name: string;
  domain: string;
  maxMailboxes: number;
  protectedMailboxes: string[];
  createdAt: Date;
} & Commercial;

type ClientRow = {
  id: number;
  name: string;
  domain: string;
  pm_key_enc: string;
  max_mailboxes: number;
  protected_mailboxes: string;
  created_at: Date;
  plan: string;
  price: string | null;
  renewal_price: string | null;
  includes: string;
  start_date: string | Date | null;
  renewal_date: string | Date | null;
  contact_name: string;
  contact_phone: string;
  notes: string;
};

function toDateString(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function toNumber(value: string | null): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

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
    plan: (["correo", "correo-web", "otro"].includes(row.plan) ? row.plan : "otro") as Plan,
    price: toNumber(row.price),
    renewalPrice: toNumber(row.renewal_price),
    includes: row.includes,
    startDate: toDateString(row.start_date),
    renewalDate: toDateString(row.renewal_date),
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    notes: row.notes,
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

export async function createClient(
  input: {
    name: string;
    domain: string;
    pmKeyEnc: string;
    maxMailboxes: number;
    protectedMailboxes: string;
  } & Commercial,
): Promise<number> {
  const sql = await db();
  const rows = await sql<{ id: number }[]>`
    INSERT INTO clients (name, domain, pm_key_enc, max_mailboxes, protected_mailboxes,
      plan, price, renewal_price, includes, start_date, renewal_date, contact_name, contact_phone, notes)
    VALUES (${input.name}, ${input.domain}, ${input.pmKeyEnc}, ${input.maxMailboxes}, ${input.protectedMailboxes},
      ${input.plan}, ${input.price}, ${input.renewalPrice}, ${input.includes}, ${input.startDate},
      ${input.renewalDate}, ${input.contactName}, ${input.contactPhone}, ${input.notes})
    RETURNING id`;
  return rows[0].id;
}

export async function updateCommercial(id: number, c: Commercial) {
  const sql = await db();
  await sql`
    UPDATE clients SET plan = ${c.plan}, price = ${c.price}, renewal_price = ${c.renewalPrice},
      includes = ${c.includes}, start_date = ${c.startDate}, renewal_date = ${c.renewalDate},
      contact_name = ${c.contactName}, contact_phone = ${c.contactPhone}, notes = ${c.notes}
    WHERE id = ${id}`;
}

// ---------- Freno de intentos de ingreso ----------

/** Devuelve true si la clave (IP o correo) está bloqueada por demasiados intentos. */
export async function isLoginLocked(key: string): Promise<boolean> {
  const sql = await db();
  const rows = await sql<{ count: number; until: Date }[]>`SELECT count, until FROM login_attempts WHERE key = ${key}`;
  const row = rows[0];
  return !!row && row.count >= 5 && new Date(row.until) > new Date();
}

export async function registerFailedLogin(key: string) {
  const sql = await db();
  await sql`
    INSERT INTO login_attempts (key, count, until) VALUES (${key}, 1, now() + INTERVAL '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN login_attempts.until < now() THEN 1 ELSE login_attempts.count + 1 END,
      until = now() + INTERVAL '15 minutes'`;
}

export async function clearLoginAttempts(key: string) {
  const sql = await db();
  await sql`DELETE FROM login_attempts WHERE key = ${key}`;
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
