import { NextResponse } from "next/server";
import { handle, HttpError, readJson, str } from "@/lib/api";
import { belongsTo, isProtected, mailboxApi, resolveClient } from "@/lib/clients";
import { audit, type Client } from "@/lib/db";
import { generatePassword } from "@/lib/password";

// Parte antes de la @: letras, números, punto, guion y guion bajo; sin símbolos al inicio ni al final.
const LOCAL_PART = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/;

async function domainMailboxes(client: Client) {
  const api = await mailboxApi(client);
  const users = await api.listUsers();
  return users.map((u) => u.toLowerCase()).filter((u) => belongsTo(client, u)).sort();
}

/** Lista los correos del cliente. */
export async function GET(request: Request) {
  return handle("any", async (session) => {
    const client = await resolveClient(session, new URL(request.url).searchParams.get("cliente"));
    const addresses = await domainMailboxes(client);
    return NextResponse.json({
      clientId: client.id,
      clientName: client.name,
      domain: client.domain,
      max: client.maxMailboxes,
      mailboxes: addresses.map((address) => ({ address, protected: isProtected(client, address) })),
    });
  });
}

/** Crea un correo y devuelve su contraseña una sola vez. */
export async function POST(request: Request) {
  return handle("any", async (session) => {
    const body = await readJson(request);
    const client = await resolveClient(session, body.clientId);
    const name = str(body.name).toLowerCase();
    if (!LOCAL_PART.test(name) || /[._-]{2}/.test(name)) {
      throw new HttpError("Usa solo letras, números, punto, guion o guion bajo, sin símbolos al inicio ni al final.", 400);
    }

    const address = `${name}@${client.domain}`;
    const existing = await domainMailboxes(client);
    if (existing.includes(address)) throw new HttpError("Ese correo ya existe.", 409);
    if (existing.length >= client.maxMailboxes) {
      throw new HttpError(`Llegaste al máximo de ${client.maxMailboxes} correos de tu plan. Escríbenos para ampliarlo.`, 403);
    }

    const password = generatePassword();
    await (await mailboxApi(client)).createUser(name, client.domain, password);
    await audit(session.email, client.id, "crear-correo", address);
    return NextResponse.json({ address, password }, { status: 201 });
  });
}
