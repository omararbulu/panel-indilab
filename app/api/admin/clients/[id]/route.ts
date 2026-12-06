import { NextResponse } from "next/server";
import { handle, HttpError, parseId, readJson, str } from "@/lib/api";
import { normalizeProtected } from "@/lib/clients";
import { encrypt } from "@/lib/crypto";
import { audit, getClient, updateClient } from "@/lib/db";
import { purelymail } from "@/lib/purelymail";

type Ctx = { params: Promise<{ id: string }> };

/** Actualiza nombre, tope, correos protegidos y, si se envía, la API key. */
export async function POST(request: Request, ctx: Ctx) {
  return handle("admin", async (session) => {
    const id = parseId((await ctx.params).id);
    const client = await getClient(id);
    if (!client) throw new HttpError("Cliente no encontrado.", 404);

    const body = await readJson(request);
    const name = str(body.name) || client.name;
    const maxMailboxes = Number.parseInt(String(body.maxMailboxes ?? client.maxMailboxes), 10);
    if (!Number.isFinite(maxMailboxes) || maxMailboxes < 1 || maxMailboxes > 200) {
      throw new HttpError("El tope de correos debe estar entre 1 y 200.", 400);
    }
    const apiKey = str(body.apiKey);
    if (apiKey) {
      try {
        await purelymail(apiKey).getOwnershipCode();
      } catch {
        throw new HttpError("La API key nueva no funciona. No se guardó ningún cambio.", 400);
      }
    }

    await updateClient(id, {
      name,
      maxMailboxes,
      protectedMailboxes: normalizeProtected(
        typeof body.protectedMailboxes === "string" ? body.protectedMailboxes : client.protectedMailboxes.join(","),
        client.domain,
      ),
      pmKeyEnc: apiKey ? encrypt(apiKey) : undefined,
    });
    await audit(session.email, id, "editar-cliente", apiKey ? "con API key nueva" : "");
    return NextResponse.json({ ok: true });
  });
}
