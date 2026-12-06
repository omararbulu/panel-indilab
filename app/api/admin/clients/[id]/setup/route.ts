import { NextResponse } from "next/server";
import { handle, HttpError, parseId } from "@/lib/api";
import { apiKeyFor } from "@/lib/clients";
import { audit, getClient } from "@/lib/db";
import { setupDomain } from "@/lib/setup";

type Ctx = { params: Promise<{ id: string }> };

/** Crea los registros DNS en Cloudflare y da de alta el dominio en Purelymail. */
export async function POST(_request: Request, ctx: Ctx) {
  return handle("admin", async (session) => {
    const id = parseId((await ctx.params).id);
    const client = await getClient(id);
    if (!client) throw new HttpError("Cliente no encontrado.", 404);

    const steps = await setupDomain(client.domain, await apiKeyFor(id));
    const count = (status: string) => steps.filter((s) => s.status === status).length;
    const summary = `creados ${count("creado")}, listos ${count("ok")}, pendientes ${count("pendiente")}, por revisar ${count("conflicto") + count("error")}`;
    await audit(session.email, id, "configurar-dominio", summary);
    return NextResponse.json({ steps });
  });
}
