import "server-only";
import { HttpError } from "./api";
import { decrypt } from "./crypto";
import { getClient, getClientKeyEncrypted, type Client } from "./db";
import { purelymail } from "./purelymail";
import type { Session } from "./session";

/** Valida un dominio simple (ej. empresa.com o empresa.com.pe). */
export function normalizeDomain(input: string): string | null {
  const d = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  return /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d) ? d : null;
}

export function normalizeProtected(input: string, domain: string): string {
  return input
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.endsWith(`@${domain}`))
    .join(",");
}

export async function apiKeyFor(clientId: number): Promise<string> {
  const enc = await getClientKeyEncrypted(clientId);
  if (!enc) throw new HttpError("Cliente no encontrado.", 404);
  try {
    return decrypt(enc);
  } catch {
    throw new HttpError("No se pudo descifrar la API key. ¿Cambió ENCRYPTION_KEY?", 500);
  }
}

/**
 * Determina sobre qué cliente actúa la sesión:
 * un cliente solo puede actuar sobre el suyo; el administrador elige con clientId.
 */
export async function resolveClient(session: Session, requestedId: unknown): Promise<Client> {
  let id: number;
  if (session.role === "client") {
    id = session.clientId;
  } else {
    id = typeof requestedId === "number" ? requestedId : Number.parseInt(String(requestedId ?? ""), 10);
    if (!Number.isFinite(id) || id <= 0) throw new HttpError("Falta indicar el cliente.", 400);
  }
  const client = await getClient(id);
  if (!client) throw new HttpError("Cliente no encontrado.", 404);
  return client;
}

export async function mailboxApi(client: Client) {
  return purelymail(await apiKeyFor(client.id));
}

export function belongsTo(client: Client, address: string) {
  return address.toLowerCase().endsWith(`@${client.domain}`);
}

export function isProtected(client: Client, address: string) {
  return client.protectedMailboxes.includes(address.toLowerCase());
}
