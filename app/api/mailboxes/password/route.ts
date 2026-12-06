import { NextResponse } from "next/server";
import { handle, HttpError, readJson, str } from "@/lib/api";
import { belongsTo, isProtected, mailboxApi, resolveClient } from "@/lib/clients";
import { audit } from "@/lib/db";
import { generatePassword } from "@/lib/password";

/** Genera una contraseña nueva para un correo y la devuelve una sola vez. */
export async function POST(request: Request) {
  return handle("any", async (session) => {
    const body = await readJson(request);
    const client = await resolveClient(session, body.clientId);
    const address = str(body.address).toLowerCase();

    if (!belongsTo(client, address)) throw new HttpError("Ese correo no pertenece a tu dominio.", 403);
    if (isProtected(client, address)) throw new HttpError("Este correo está protegido.", 403);

    const api = await mailboxApi(client);
    if (!(await api.listUsers()).map((u) => u.toLowerCase()).includes(address)) {
      throw new HttpError("Ese correo no existe.", 404);
    }
    const password = generatePassword();
    await api.setPassword(address, password);
    await audit(session.email, client.id, "cambiar-contraseña-correo", address);
    return NextResponse.json({ address, password });
  });
}
