import { NextResponse } from "next/server";
import { handle, HttpError, readJson, str } from "@/lib/api";
import { belongsTo, isProtected, mailboxApi, resolveClient } from "@/lib/clients";
import { audit } from "@/lib/db";

/** Elimina un correo. Exige escribir la dirección completa para confirmar. */
export async function POST(request: Request) {
  return handle("any", async (session) => {
    const body = await readJson(request);
    const client = await resolveClient(session, body.clientId);
    const address = str(body.address).toLowerCase();
    const confirmation = str(body.confirmation).toLowerCase();

    if (!belongsTo(client, address)) throw new HttpError("Ese correo no pertenece a tu dominio.", 403);
    if (isProtected(client, address)) throw new HttpError("Este correo está protegido.", 403);
    if (confirmation !== address) throw new HttpError("Para eliminar, escribe la dirección completa tal cual.", 400);

    const api = await mailboxApi(client);
    if (!(await api.listUsers()).map((u) => u.toLowerCase()).includes(address)) {
      throw new HttpError("Ese correo no existe.", 404);
    }
    await api.deleteUser(address);
    await audit(session.email, client.id, "eliminar-correo", address);
    return NextResponse.json({ ok: true });
  });
}
